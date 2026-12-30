# Alt bra?

App for iPhone og Android (Expo) med database og varsling i Supabase. Fra Vokstfra AS.

## Prøve demoen
    npm install
    EXPO_PUBLIC_DEMO=1 npx expo start --web

## Database
Supabase-prosjektet heter **Altbra** (`scnizxmjlcqhovzrocis`, Stockholm). Alt bra? skal aldri bruke eller endre det andre Vokstfra-prosjektet. Appen nekter å starte mot en annen database.

Databasen, varslingen og minuttjobben er satt opp. Anonym innlogging må være slått på under Authentication.

## Bygge til iPhone
GitHub → Actions → «Bygg iPhone-app» → Run workflow. Appen havner i TestFlight. Mac trengs ikke.

GitHub-hemmeligheter: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY`.
Supabase-hemmeligheter (bare i prosjektet Altbra): `APNS_TEAM_ID`, `APNS_KEY_ID`, `APNS_KEY`.

## Test
    npm test

## Ikke laget ennå
- SMS når push ikke kommer fram
- Betaling
- Oppdatering av batteri og siste kontakt når appen er lukket
- Overvåking som sier fra hvis selve varslingen stopper
