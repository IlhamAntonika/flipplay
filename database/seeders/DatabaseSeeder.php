<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        User::firstOrCreate(
            ['email' => 'alif@example.test'],
            ['name' => 'Alif', 'password' => 'demo12345']
        );

        User::firstOrCreate(
            ['email' => 'nisrina@example.test'],
            ['name' => 'Nisrina', 'password' => 'demo12345']
        );

        $this->call([
            CreatorSeeder::class,
            AnimeMediaSeeder::class,
        ]);
    }
}
