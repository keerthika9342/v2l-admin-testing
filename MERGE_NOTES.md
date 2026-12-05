# Merge notes: main + keerthi (admin)

Base: main (cookie + CSRF login, E-Sevai guide steps and secure previews, ticket types, confirm dialogs, responsive layout, Docker).
Added from keerthi: Games admin and district map (/events redirects to /games), cricket fonts, geography tabs
(zones, divisions, taluks, villages), beneficiary area picker, Indian mobile validation, password show/hide,
double-submit protection, instant update after rejecting an E-Sevai application.

Not carried over: token/localStorage login, .env, and the leftover patch folders (accounts/, admin-src/, README.txt).
The backend part of keerthi's patch (mobile validation) is now in the merged backend. Use that backend with this app.
