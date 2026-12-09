<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The frontend sends "Accept-Language: fr" or "en" (the language chosen on the site).
 * We answer in the same language, so the validation messages match the page.
 */
class SetLocaleFromHeader
{
    private const SUPPORTED = ['fr', 'en'];

    public function handle(Request $request, Closure $next): Response
    {
        // getPreferredLanguage() reads the header and picks the best supported language
        $locale = $request->getPreferredLanguage(self::SUPPORTED) ?? config('app.locale');

        app()->setLocale($locale);

        return $next($request);
    }
}
