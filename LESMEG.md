# Alt bra?

App for iPhone og Android (Expo) med database og varsling i Supabase. Fra Vokstfra AS.

## Prøve demoen
    npm install
    EXPO_PUBLIC_DEMO=1 npx expo start --web

## Database
Supabase-prosjektet heter **Altbra** (`scnizxmjlcqhovzrocis`, Stockholm). Alt bra? skal aldri bruke eller endre det andre Vokstfra-prosjektet. Appen nekter å starte mot en annen database.

Databasen, varslingen og minuttjobben er satt opp. Anonym innlogging må være slått på under Authentication.

## Bygge til iPhone
Med skytjenesten til Expo (Mac trengs ikke, men en datamaskin med Node):

    npm install
    npx eas-cli@latest login
    npx eas-cli@latest init
    npx eas-cli@latest build -p ios --profile production
    npx eas-cli@latest submit -p ios

Du logger inn med Expo- og Apple-kontoen underveis. Si ja når den spør om å lage pushnøkkel. Appen dukker opp i TestFlight.

## Test
    npm test

## Ikke laget ennå
- SMS når push ikke kommer fram
- Betaling
- Oppdatering av batteri og siste kontakt når appen er lukket
- Overvåking som sier fra hvis selve varslingen stopper
