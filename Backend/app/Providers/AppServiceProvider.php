<?php

namespace App\Providers;

use App\Support\Phone;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Windows + `php artisan serve`: the dev server only receives a short list of environment
        // variables, and TEMP/TMP are not in it. PHP then cannot create the temporary file for an
        // upload, so EVERY photo fails ("The child photo failed to upload" → 422).
        // Passing TEMP and TMP through fixes it. (Production servers like Nginx/Apache are not affected.)
        if (PHP_OS_FAMILY === 'Windows') {
            ServeCommand::$passthroughVariables[] = 'TEMP';
            ServeCommand::$passthroughVariables[] = 'TMP';
        }
    }

    public function boot(): void
    {
        $this->configureRateLimits();
    }

    /**
     * Rate limits protect the public forms (no account needed) against spam and fake alerts.
     * Use them on a route with ->middleware('throttle:name').
     */
    private function configureRateLimits(): void
    {
        $limits = config('safeme.rate_limits');

        RateLimiter::for('login', fn (Request $request) => Limit::perMinute($limits['logins_per_minute'])
            ->by('login:' . $request->ip()));

        RateLimiter::for('public-forms', fn (Request $request) => Limit::perHour($limits['forms_per_ip_per_hour'])
            ->by('forms:' . $request->ip()));

        // GPS devices: limited per device serial AND per IP. The IP limit stops an attacker who
        // sends a new fake serial on every request to get a fresh bucket each time.
        RateLimiter::for('tracker', fn (Request $request) => [
            Limit::perMinute($limits['tracker_points_per_minute'])
                ->by('tracker:' . hash('sha256', (string) $request->header('X-Device-Serial', $request->ip()))),
            Limit::perMinute($limits['tracker_per_ip_per_minute'])->by('tracker-ip:' . $request->ip()),
        ]);

        // Claiming a device with its sticker code: per user (stops guessing codes).
        RateLimiter::for('claims', fn (Request $request) => Limit::perMinute($limits['claims_per_minute'])
            ->by('claims:' . ($request->user()?->id ?? $request->ip())));

        RateLimiter::for('comments', fn (Request $request) => Limit::perMinute($limits['comments_per_minute'])
            ->by('comments:' . ($request->user()?->id ?? $request->ip())));

        // Missing child reports: limited by IP (one machine) AND by phone (one person on many networks).
        RateLimiter::for('reports', function (Request $request) use ($limits) {
            $result = [Limit::perHour($limits['reports_per_ip_per_hour'])->by('reports-ip:' . $request->ip())];

            $phone = Phone::normalize($request->input('reporter_phone'));
            if ($phone) {
                $result[] = Limit::perDay($limits['reports_per_phone_per_day'])
                    ->by('reports-phone:' . Phone::fingerprint($phone));
            }

            return $result;
        });
    }
}
