<?php

// English: Laravel's built-in messages are used, this file only adds clearer messages
// for some SafeMe fields (Laravel merges it with its own lang/en/validation.php).

$phone = ['regex' => 'Enter a valid Cameroon number, e.g. 6 90 00 00 00.'];
$inCameroon = ['between' => 'This place is outside Cameroon.'];

return [
    'custom' => [
        'reporter_phone' => $phone,
        'witness_phone'  => $phone,
        'owner_phone'    => $phone,
        'finder_phone'   => $phone,
        'phone'          => $phone,
        'last_seen_lat'  => $inCameroon,
        'last_seen_lng'  => $inCameroon,
        'lat'            => $inCameroon,
        'lng'            => $inCameroon,
    ],
];
