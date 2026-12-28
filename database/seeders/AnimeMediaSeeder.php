<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;

class AnimeMediaSeeder extends Seeder
{
    public function run(): void
    {
        try {
            $exitCode = Artisan::call('anime:sync', ['--limit' => 12]);
            $output = trim(Artisan::output());
            if ($output !== '' && $this->command) {
                $this->command->line($output);
            }
            if ($exitCode !== 0 && $this->command) {
                $this->command->warn('Sinkronisasi anime dilewati (AniList tidak dapat dihubungi).');
            }
        } catch (\Throwable $exception) {
            $this->command?->warn('Sinkronisasi anime dilewati: ' . $exception->getMessage());
        }
    }
}
