# Calendari degli studenti e firewall notturno

La funzione privata `api/astra-calendar-firewall.ts` gestisce solo la regola
`ASTRA - Aggiornamenti calendario studenti 20-08` del progetto Vercel `astra-web`.
Non cambiare il piano CDN per attivarla.

- Dalle 20 incluse alle 8 escluse, ora di Roma, la regola usa Deny.
- Dalle 8 alle 20 usa Log. Le richieste arrivano normalmente al calendario.
- Sono interessati soltanto GET e HEAD di produzione sotto
  `/api/calendars/university/` con `If-None-Match` oppure `If-Modified-Since`.
  Un download senza entrambi gli header passa sempre questa regola.
  Gli header indicano un controllo della copia locale. Il firewall non conosce
  lo stato del calendario. Anche correzioni, cancellazioni e revoche possono
  arrivare alla prima sincronizzazione successiva alla riapertura.
- Il calendario temporaneo `/api/prova-calendario.ics` ha orari propri.

Vercel Schedules esegue un controllo ai minuti 0, 2, 5, 15, 30 e 45 di ogni
ora. La funzione usa l'orario reale di esecuzione e scrive tramite PATCH
solo quando serve. Ogni modifica viene riletta. Un'esecuzione tardiva o
duplicata non applica una fascia passata. La modifica può richiedere
qualche istante oltre l'orario pianificato. Le esecuzioni successive
riprovano in caso di errore.

## Verifica

In Vercel controllare le esecuzioni di `astra-calendar-firewall` sotto Schedules,
poi l'azione della regola in Firewall → Rules. Nei log CDN filtrare per la
route `/api/calendars/university/[token]` e per la regola. Non esportare i
link personali. I test locali non contattano Vercel e richiedono Node con
supporto alla rimozione dei tipi TypeScript.

```sh
node --test scripts/astra-calendar-firewall.test.mjs
```

## Sospensione e ripristino

**Prima di rimuovere la pianificazione, ritirare il token o ripristinare un
deploy precedente**, disabilitare la sola regola dei calendari in Firewall →
Rules, pubblicare la modifica e verificare che risulti disabilitata. La
funzione rispetta la disabilitazione manuale e non ricrea una regola rimossa.
Se serve, sospendere quindi la pianificazione. Disattivare solo la
pianificazione durante la notte lascerebbe in vigore Deny anche di giorno.

Se la pianificazione o il token smettono di funzionare, l'ultima azione
rimane sul firewall. In caso di mancata riapertura disabilitare la regola
come sopra. Per ripartire, controllare che il token sia valido e limitato
al solo progetto, salvato come variabile sensibile di produzione
`ASTRA_CALENDAR_WAF_TOKEN`. Dopo una rotazione effettuare un nuovo deploy.
Riattivare la regola in Log e la pianificazione, eseguire un controllo
manuale da Schedules e verificare l'azione per l'ora di Roma corrente.
