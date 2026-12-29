<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMediaLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Identitas pengguna diambil dari token di controller (auth:api).
    }

    public function rules(): array
    {
        return [
            'media_id' => ['required', 'integer', 'exists:media,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'media_id.required' => 'Media wajib dipilih.',
            'media_id.integer' => 'ID media harus berupa angka.',
            'media_id.exists' => 'Media yang dipilih tidak ditemukan.',
        ];
    }
}
