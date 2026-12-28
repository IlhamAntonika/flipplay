<?php

namespace App\Console\Commands;

use App\Models\Media;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class SyncAnimeMedia extends Command
{
    protected $signature = 'anime:sync {--limit=12 : Jumlah anime populer yang diimpor dari AniList}';

    protected $description = 'Sinkronkan katalog anime populer dari AniList ke tabel media (koleksi internal FlipPlay)';

    private const ENDPOINT = 'https://graphql.anilist.co';

    public function handle(): int
    {
        $limit = max(1, min(25, (int) $this->option('limit')));

        $query = <<<'GQL'
        query PopularAnime($limit: Int) {
            Page(page: 1, perPage: $limit) {
                media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
                    id
                    title { english romaji }
                    format
                    genres
                    seasonYear
                    episodes
                    averageScore
                    description(asHtml: false)
                    coverImage { extraLarge large }
                }
            }
        }
        GQL;

        try {
            $response = Http::timeout(25)->retry(2, 400)->acceptJson()->post(self::ENDPOINT, [
                'query' => $query,
                'variables' => ['limit' => $limit],
            ]);
        } catch (\Throwable $exception) {
            $this->error('Tidak dapat terhubung ke AniList: ' . $exception->getMessage());

            return self::FAILURE;
        }

        $items = $response->json('data.Page.media');
        if (! $response->successful() || ! is_array($items) || $items === []) {
            $this->error('AniList tidak mengembalikan data anime.');

            return self::FAILURE;
        }

        $created = 0;
        $updated = 0;

        foreach ($items as $item) {
            $animeId = (int) ($item['id'] ?? 0);
            if ($animeId <= 0) {
                continue;
            }

            $title = trim((string) ($item['title']['english'] ?? $item['title']['romaji'] ?? ''));
            if ($title === '') {
                $title = 'Anime #' . $animeId;
            }
            $title = Str::limit($title, 150, '');

            $genres = array_values(array_filter($item['genres'] ?? [], 'is_string'));
            $genre = Str::limit(implode(', ', array_slice($genres, 0, 2)), 100, '') ?: 'Anime';

            $thumbnailPath = $this->ensurePoster(
                $animeId,
                $title,
                $item['coverImage']['extraLarge'] ?? $item['coverImage']['large'] ?? null
            );

            $media = Media::query()->updateOrCreate(
                ['title' => $title],
                [
                    'type' => $this->mapType($item['format'] ?? null),
                    'genre' => $genre,
                    'release_year' => $item['seasonYear'] ?? null,
                    'description' => $this->cleanDescription($item['description'] ?? null),
                    'thumbnail_path' => $thumbnailPath,
                ]
            );

            $media->wasRecentlyCreated ? $created++ : $updated++;
        }

        $this->info("Sinkronisasi anime selesai: {$created} ditambah, {$updated} diperbarui.");

        return self::SUCCESS;
    }

    private function mapType(?string $format): string
    {
        return match ($format) {
            'MOVIE' => 'film',
            'MUSIC' => 'music',
            default => 'series',
        };
    }

    private function cleanDescription(?string $text): ?string
    {
        if (! $text) {
            return null;
        }

        $text = preg_replace('/<br\s*\/?>/i', "\n", $text);
        $text = html_entity_decode(strip_tags((string) $text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = trim((string) preg_replace("/\n{3,}/", "\n\n", $text));

        return $text === '' ? null : Str::limit($text, 1200, '…');
    }

    private function ensurePoster(int $animeId, string $title, ?string $url): string
    {
        $disk = Storage::disk('public');
        $jpgPath = "media/anime/{$animeId}.jpg";
        $svgPath = "media/anime/{$animeId}.svg";

        if ($disk->exists($jpgPath)) {
            return $jpgPath;
        }
        if ($disk->exists($svgPath)) {
            return $svgPath;
        }

        if ($url) {
            try {
                $response = Http::timeout(20)->retry(2, 300)->get($url);
                $contentType = (string) $response->header('Content-Type');
                $body = $response->body();

                if ($response->successful() && strlen($body) > 1000 && str_starts_with($contentType, 'image/')) {
                    $disk->put($jpgPath, $body);

                    return $jpgPath;
                }
            } catch (\Throwable) {
                // Jaringan gagal: lanjut ke poster SVG lokal.
            }
        }

        $disk->put($svgPath, $this->fallbackSvg($title));

        return $svgPath;
    }

    private function fallbackSvg(string $title): string
    {
        $safeTitle = htmlspecialchars(Str::limit($title, 40, '…'), ENT_QUOTES | ENT_XML1, 'UTF-8');

        return <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b1d3a"/>
      <stop offset="1" stop-color="#0a0a0b"/>
    </linearGradient>
  </defs>
  <rect width="600" height="900" fill="url(#g)"/>
  <rect x="48" y="56" width="44" height="44" fill="#3a5cff"/>
  <text x="48" y="140" fill="#8f8f8b" font-family="monospace" font-size="18" letter-spacing="3">ANIME · FLIPPLAY</text>
  <text x="48" y="760" fill="#ecece8" font-family="sans-serif" font-weight="700" font-size="44">{$safeTitle}</text>
  <text x="48" y="812" fill="#8f8f8b" font-family="monospace" font-size="18" letter-spacing="2">KATALOG ANILIST</text>
</svg>
SVG;
    }
}
