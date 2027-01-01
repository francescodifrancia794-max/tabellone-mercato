# Tabellone Mercato

App di calciomercato e notizie di calcio. Ogni notizia ha la sua fonte, l'orario e uno stato: ufficiale, trattativa avanzata, trattativa in corso, rumor, sfumata.

## Cosa serve per metterla online

| Nome | Obbligatoria | A cosa serve |
|---|---|---|
| `DATABASE_URL` | sì, online | Indirizzo di un database PostgreSQL. Su Render gratuito i file si cancellano a ogni riavvio, quindi il database deve stare fuori |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | sì | Accesso al pannello amministratore. Password di almeno 10 caratteri |
| `CODICE_INVITO` | consigliata | Se c'è, l'app è privata: si entra solo con un account, e per crearlo serve il codice |
| `APIFOOTBALL_KEY` | no | Chiave gratuita di API-Football: aggiunge stemmi e foto dei giocatori |
| `PUBLIC_URL` | no | Indirizzo pubblico dell'app |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | no | Chiavi delle notifiche. Se mancano l'app le crea e le conserva nel database |

Nessuna di queste va scritta nei file del progetto: si inseriscono nelle impostazioni del servizio.

## Provarla sul computer

Serve Node.js 20 o successivo.

    npm install
    npm start

Poi si apre http://localhost:4020. Senza `DATABASE_URL` usa un database locale nella cartella `.dati`.

    npm test

## Come lavora

- Legge le fonti ogni 10 minuti mentre è accesa. Se una fonte non risponde, le altre continuano e l'errore compare nel pannello.
- Conserva titolo, breve estratto, link e fonte. Gli articoli si leggono sul sito originale.
- "Ufficiale" compare solo se lo afferma una fonte. "Verificato" richiede il comunicato di un club.
- Un'operazione conserva tutti i cambi di stato, con data e fonte.
- L'analisi è automatica e si basa sui titoli: può sbagliare. Dal pannello si corregge, e la correzione resta registrata.

## Fantacalcio

Ogni utente sceglie i propri giocatori tra le rose di Serie A (al massimo 60) e vede una stima di quanto è probabile che lascino la squadra, con i motivi e le fonti. La regola è in `src/motore/partenza.js`: si parte dal 5% a gennaio e dal 12% in estate, un rumor vale il 22%, una trattativa in corso il 50%, una avanzata l'85%. Più testate la alzano, il tempo senza novità la abbassa. Il 100% compare solo per partenze ufficiali. I pesi sono una scelta dell'app, non una misura statistica.

## Limiti da conoscere

- Sul piano gratuito di Render l'app si addormenta quando nessuno la usa. In quel periodo non legge le fonti e non manda notifiche. Alla riapertura si aggiorna.
- La Gazzetta dello Sport è presente ma spenta. Fabrizio Romano è seguito dal suo canale YouTube.
- I valori di mercato non hanno una fonte gratuita autorizzata: li inserisce l'amministratore, con fonte e data.
- Rose, prestiti e trasferimenti passati vengono da Wikipedia (licenza CC BY-SA).
- Le foto delle notizie appartengono alle testate indicate. Prima di aprire l'app al pubblico serve la loro autorizzazione.
