<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\MediaLink;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MediaLinkApiTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role = 'user'): User
    {
        $user = User::create([
            'name' => 'Mahasiswa UAP',
            'email' => uniqid('uap_', true) . '@example.test',
            'password' => 'password-uap',
        ]);

        if ($role !== 'user') {
            $user->forceFill(['role' => $role])->save();
        }

        return $user->refresh();
    }

    private function makeMedia(): Media
    {
        return Media::create([
            'title' => 'Uji Media ' . uniqid(),
            'type' => 'film',
            'genre' => 'Drama',
        ]);
    }

    private function tokenFor(User $user): string
    {
        return auth('api')->login($user);
    }

    public function test_buat_tautan_menghasilkan_token_acak_dan_masa_berlaku_24_jam(): void
    {
        $user = $this->makeUser();
        $media = $this->makeMedia();

        $response = $this->withToken($this->tokenFor($user))
            ->postJson('/api/links', ['media_id' => $media->id]);

        $response->assertCreated();
        $response->assertJsonPath('data.media.id', $media->id);

        $token = $response->json('data.token');
        $this->assertIsString($token);
        $this->assertGreaterThanOrEqual(20, strlen($token));

        $expiresAt = $response->json('data.expires_at');
        $diff = strtotime($expiresAt) - time();
        $this->assertGreaterThan(23 * 3600, $diff);
        $this->assertLessThanOrEqual(24 * 3600, $diff);
    }

    public function test_buka_tautan_publik_hanya_mengembalikan_data_media(): void
    {
        $user = $this->makeUser();
        $media = $this->makeMedia();
        $link = MediaLink::create([
            'user_id' => $user->id,
            'media_id' => $media->id,
            'token' => str_repeat('a', 40),
            'expires_at' => now()->addDay(),
        ]);

        $this->getJson('/api/links/' . $link->token)
            ->assertOk()
            ->assertJsonPath('data.title', $media->title)
            ->assertJsonMissingPath('data.user')
            ->assertJsonMissingPath('data.email')
            ->assertJsonMissingPath('data.user_id');
    }

    public function test_tautan_kedaluwarsa_ditolak(): void
    {
        $user = $this->makeUser();
        $media = $this->makeMedia();
        $link = MediaLink::create([
            'user_id' => $user->id,
            'media_id' => $media->id,
            'token' => str_repeat('b', 40),
            'expires_at' => now()->subHour(),
        ]);

        $this->getJson('/api/links/' . $link->token)->assertStatus(410);
    }

    public function test_tautan_dicabut_tidak_dapat_dibuka_lagi(): void
    {
        $user = $this->makeUser();
        $media = $this->makeMedia();
        $link = MediaLink::create([
            'user_id' => $user->id,
            'media_id' => $media->id,
            'token' => str_repeat('c', 40),
            'expires_at' => now()->addDay(),
        ]);

        $this->withToken($this->tokenFor($user))
            ->deleteJson('/api/links/' . $link->id)
            ->assertOk();

        $this->getJson('/api/links/' . $link->token)->assertNotFound();
    }

    public function test_pengguna_hanya_melihat_dan_mencabut_tautan_miliknya(): void
    {
        $pemilik = $this->makeUser();
        $orangLain = $this->makeUser();
        $media = $this->makeMedia();
        $link = MediaLink::create([
            'user_id' => $pemilik->id,
            'media_id' => $media->id,
            'token' => str_repeat('d', 40),
            'expires_at' => now()->addDay(),
        ]);

        $this->withToken($this->tokenFor($orangLain))
            ->getJson('/api/links')
            ->assertJsonCount(0, 'data');

        $this->withToken($this->tokenFor($orangLain))
            ->deleteJson('/api/links/' . $link->id)
            ->assertForbidden();

        $this->withToken($this->tokenFor($pemilik))
            ->deleteJson('/api/links/' . $link->id)
            ->assertOk();
    }

    public function test_buat_tautan_membutuhkan_autentikasi_dan_media_valid(): void
    {
        $media = $this->makeMedia();

        $this->postJson('/api/links', ['media_id' => $media->id])->assertUnauthorized();

        $user = $this->makeUser();
        $this->withToken($this->tokenFor($user))
            ->postJson('/api/links', ['media_id' => 999999])
            ->assertUnprocessable();
    }
}
