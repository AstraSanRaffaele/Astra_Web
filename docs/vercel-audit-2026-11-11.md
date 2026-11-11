# Audit Vercel e calendari ASTRA 11 novembre 2026

**Conviene mantenere Vercel Pro durante la verifica delle ottimizzazioni.** Il consumo osservato dal 4 novembre è già di 3h31 di Active CPU, 479.150 Function Invocations e 316.910 CDN Requests. Il ritmo iniziale supera diverse quote Hobby nella proiezione mensile. Le modifiche applicative sono preparate nel repository. L’utente ha applicato il SQL su Supabase e condiviso l’esito positivo dell’inventario l’11 novembre. Il deployment Vercel è ancora da eseguire; Firewall e fatturazione non sono stati modificati.

L’audit riguarda Next.js 16.2.4, Supabase JS 2.103.2, Supabase SSR 0.10.2 e Vercel Analytics 2.0.1. La cartella attuale è `Desktop/Progetti/Astra_Web`. Sono state preservate le modifiche già presenti e l’organizzazione della sezione calendario sotto `app`.

## Misure osservate

Le seguenti misure provengono dalla dashboard Vercel consultata l’11 novembre, intorno alle 13:40 Europe/Rome. I dati di fatturazione possono avere un’ora di ritardo; alcuni valori sono arrotondati dalla dashboard.

| Periodo | Risorsa | Misura osservata |
|---|---|---:|
| Ciclo 4 novembre–4 dicembre, trascorso fino alla consultazione | Active CPU | 3h31 |
| Stesso ciclo | Function Invocations | 479.150 |
| Stesso ciclo | CDN Requests | 316.910 |
| Stesso ciclo | Web Analytics Events | 6.960 |
| Stesso ciclo | Provisioned Memory | 55,87 GB-h |
| Stesso ciclo | Fast Data Transfer | circa 10 GB |
| Stesso ciclo | Fast Origin Transfer | circa 2 GB |
| Stesso ciclo | CDN Additional CPU Duration | circa 5 minuti |
| Stesso ciclo | Observability Events | circa 1,53 milioni |
| Ultimi 7 giorni, tutti gli ambienti | Feed calendario | circa 212.000 invocazioni, 2h CPU, P75 537 ms |
| Ultimi 7 giorni, tutti gli ambienti | Worker calendario | 739 invocazioni, 4 minuti CPU, P75 12 s |
| Ultimi 7 giorni, tutti gli ambienti | Proxy | circa 258.000 invocazioni, durata media 18 ms |
| Ultimi 7 giorni, tutti gli ambienti | Memoria delle funzioni | media 253 MB, allocazione mostrata 2,05 GB |

Nella vista Proxy la tabella delle richieste mostrava circa 282.000, mentre il grafico delle invocazioni mostrava 258.000. Non sono stati sommati né trattati come lo stesso contatore. Analogamente, le 212.000 invocazioni della tabella Functions non vengono sommate al totale aggregato del grafico senza chiarire il relativo filtro.

Nel ciclo Pro la dashboard mostrava circa $3,64 di infrastruttura interamente coperti dal credito incluso di $20, e una licenza Pro da $20. Non è stato attivato alcun servizio aggiuntivo.

## Allarme dell’11 novembre e rete GARR

L’allarme è iniziato alle 11:45, è stato rilevato alle 11:45:22 e l’indagine automatica Vercel è terminata alle 11:50:52. Il riepilogo Vercel descrive un comportamento di crawling e attribuisce circa il 43% del traffico della propria finestra a un IP GARR con più User-Agent iPhone Safari. Questo è il risultato dell’indagine Vercel, non un’identificazione indipendente di una persona o di un dispositivo.

Alla consultazione la finestra si era estesa a circa due ore: circa 15.000 richieste, con 5.600 sulla route calendario, 3.900 sulla home e 1.900 su login. Questi valori non coincidono con i 2.400 accessi nei primi sei minuti e non sono attribuibili integralmente al client segnalato. Il riepilogo riporta soprattutto 200/304/307, pochi 404 e nessun 5xx nel picco iniziale.

L’accesso a molte route in sequenza è compatibile con automazione. IP condiviso, ASN universitario e User-Agent diversi restano compatibili anche con NAT e più studenti. Nessun IP, ASN, client Apple o utente è stato bloccato. Il valore di CPU attribuibile al singolo client non è ricavabile dai soli totali CDN osservati.

Per una diagnosi più forte servono, sulla stessa finestra temporale, richieste al minuto per route normalizzata, metodo, stato, cache status, deployment e classe di client; la correlazione con Function Invocations e Active CPU; e la distribuzione temporale dei percorsi richiesti. Gli export devono mascherare i token negli URL e non contenere cookie o Authorization. La cronologia di singoli token validi non è stata esportata e non ci sono prove di sottrazione dei token.

## Cause tecniche individuate

1. Il proxy intercettava quasi ogni pagina, API e feed, costruendo un client Supabase e verificando la sessione anche per contenuti pubblici e abbonamenti che non usano cookie.
2. Ogni GET del feed caricava il record completo, leggeva fino a tre sorgenti Medicina, decodificava gli eventi, li univa, deduplicava, filtrava e ordinava, generava l’intero ICS e ne calcolava l’ETag. Anche una risposta 304 ripeteva questo lavoro.
3. Le API pubbliche delle matricole leggevano le stesse impostazioni dal database per ciascuna richiesta. Sono presenti migliaia di invocazioni settimanali pur trattandosi di due flag e date pubbliche.
4. Il recorder precedente poteva applicare la regola automatica delle 100 richieste se fosse stato installato il relativo SQL. Il nuovo codice usa un recorder distinto privo di revoca e il SQL sostituisce anche il vecchio ingresso.
5. Le API applicavano la fine del periodo delle lezioni come scadenza del token. La documentazione prevedeva anche un job di cancellazione stagionale delle sottoscrizioni e la rimozione dei vecchi hash revocati.

Le route amministrative, prenotazioni, convenzione libri, ranking, wallet e profilo dipendono da autorizzazioni o dati personali: non è stata applicata una cache condivisa. Home, login, privacy, convenzioni ed altre pagine pubbliche risultano già statiche nella build: non richiedevano una conversione generale a ISR.

I timer a un secondo nel profilo e nelle matricole aggiornano contatori locali, senza richieste HTTP: ridurli non avrebbe ridotto le invocazioni. Il polling del calendario avviene durante un’importazione ed è già sospeso nel weekend; non è stato rallentato per ottenere un risparmio apparente. Le letture UniSR sono già condivise e protette da lease: le invocazioni del worker rappresentano batch riprendibili, non una sincronizzazione per ogni studente.

## Modifiche implementate

### Proxy e risposte pubbliche

Il matcher del proxy comprende soltanto dashboard, admin e profilo. I controlli di autorizzazione delle API rimangono nei rispettivi handler. I redirect privati conservano percorso di ritorno e cookie aggiornati e usano `private, no-store`.

La modalità manutenzione è mantenuta con rewrite in `next.config.ts`, evitando un proxy su tutte le pagine durante il normale funzionamento. Come per le altre impostazioni Vercel, una modifica della variabile richiede una nuova build. API, asset, robots e sitemap restano esclusi dalla riscrittura.

`/api/matricole/status` e `/api/matricole/course-settings` sono route statiche con ISR a 60 secondi. Un cache tag comune deduplica le letture dei dati pubblici. Dopo un salvataggio amministrativo vengono invalidati sia il tag, con scadenza immediata, sia i due percorsi. Gli errori restituiscono 503, senza dettagli interni e con `no-store`. I link WhatsApp privati non entrano in queste risposte.

Il client Supabase con ruolo di servizio viene riusato nell’istanza server senza sessione utente persistente. I client autenticati dei singoli utenti rimangono separati.

### Calendari persistenti e revoche

La tabella privata `university_calendar_deliveries` conserva corpo ICS, ETag, Last-Modified, hash dei contenuti e impronte delle impostazioni e delle sorgenti. Un trigger calcola il contenuto SHA-256 per corso e anno quando viene pubblicato, evitando il trasferimento degli eventi per ogni download.

Ogni richiesta verifica il token attuale, `enabled` e `revoked_at` con una RPC prima di usare l’ICS salvato. A cache valida non vengono rilette o rielaborate le sorgenti. Una risposta 304 o HEAD può evitare anche il trasferimento del corpo dal database. Su una prima richiesta o un’impronta diversa viene generata la rappresentazione necessaria, salvata soltanto se token e impronta sono ancora correnti. Una revoca concorrente prevale sul risultato della generazione.

Se cambia una lezione esclusa dai propri filtri, l’hash semantico del calendario rimane uguale: si riusano i medesimi byte, ETag e data. Avanzare soltanto `last_synced_at` delle sorgenti non rigenera tutti gli ICS. Una cancellazione effettiva di lezioni cambia invece il feed completo, preservando gli UID delle altre lezioni.

L’invalidazione avviene mediante versioni dei dati, senza un TTL di sei ore: la prima consultazione successiva a una pubblicazione vede l’impronta corrente. Le tre sincronizzazioni feriali alle 08:00, 12:00 e 18:00 Europe/Rome, la pausa nel weekend e il limite del periodo di lettura restano invariati. Un ciclo può pubblicare i diversi corsi progressivamente; non viene introdotto un limite artificiale alle richieste o alle modifiche necessarie. La generazione è su richiesta dopo una pubblicazione, non un nuovo lavoro periodico per ciascun utente.

**Le richieste dei dispositivi non causano più revoche automatiche.** Il recorder è soltanto diagnostico. Restano la revoca manuale singola e multipla, il pannello riservato al proprietario, i tre eventi di avviso, la rigenerazione esplicita e il vecchio URL vuoto dopo la sostituzione. I token già revocati non vengono riattivati. I token validi non scadono alla fine del semestre; i contenuti storici salvati restano disponibili anche quando le sorgenti passano al nuovo anno.

Non sono usati IP o User-Agent come identità; non sono introdotti 429, CAPTCHA o challenge sugli ICS. L’header `X-Astra-Calendar-Cache` permette una verifica senza registrare token o dati degli utenti.

### Sicurezza dei token e indicizzazione

I token usano `randomBytes(32)` e base64url: 256 bit di casualità. I feed con formato non valido vengono rifiutati prima di accedere al database. Le API personali verificano account, id del proprietario e autorizzazione; il monitor espone hash, non i token originali. Non sono stati trovati token inseriti in sitemap o pagine pubbliche nel codice esaminato.

Sono stati aggiunti `robots.txt` per API e aree private, header `X-Robots-Tag` sulle relative risposte e `Referrer-Policy: no-referrer` sulle route sensibili. Le pagine pubbliche rimangono consentite. Robots e noindex non sostituiscono l’autorizzazione. La sitemap usa il dominio canonico con www ed evita date di modifica inventate a ogni build.

Vercel riceve necessariamente l’URL richiesto e può conservarlo nei log: l’assenza di token nei log del provider non è dimostrabile dal repository. Per analisi ed export usare route normalizzate e mascherare il segmento segreto. Non è stata registrata una richiesta a un token reale per fare questi test.

### Protezione delle candidature

L’endpoint delle candidature poteva inviare email senza autenticazione, benché il modulo richiedesse già il login. Ora verifica l’account confermato sul server e ricava l’email di risposta dall’account verificato, rifiutando origine estranea, input non JSON, campi eccessivi e ritorni a capo nel nome. Il destinatario e il modulo restano quelli esistenti. I test usano un trasporto SMTP simulato; nessuna email è stata inviata.

### Analytics, memoria e dimensioni

Analytics è ora montato una volta nel layout radice. Le precedenti tre installazioni erano in gruppi di layout alternativi: non è stato dimostrato un triplicamento degli eventi. Il filtro elimina query e frammenti dagli eventi e scarta percorsi API, conservando le visite ordinarie. Analytics rimane attivo; non è stimato un risparmio percentuale sugli eventi.

Il repository ha circa 17 MB di asset pubblici e 599 MB di dipendenze installate localmente; `node_modules` e `.next` sono esclusi dal controllo versione. Le dimensioni locali non corrispondono ai bundle server fatturati. La build continua a separare wallet e altre route dal feed; non sono stati rimossi pacchetti o modificati asset grafici per un guadagno non dimostrato. Non è stata ridotta l’allocazione di memoria né disabilitata Observability.

## Cache considerate e scelta

| Soluzione | Effetto | Decisione |
|---|---|---|
| CDN pubblica per ICS per 6 ore | Può evitare invocazioni, ma un token revocato può restare servibile durante la freschezza | Non attivata |
| Cache privata persistente e verifica del token a ogni richiesta | Elimina ripetute generazioni mantenendo il controllo delle revoche | Implementata con SQL da installare |
| Cache di dati Next.js sugli ICS | Riduce calcoli ma non sostituisce il controllo dei token né garantisce da sola un hit CDN | Non usata come autorizzazione |
| Supabase Storage pubblico | Il possesso dell’URL rende direttamente accessibili i contenuti | Non adatto ai link personali revocabili |
| Storage privato con URL firmato | Richiede un altro URL e una strategia per firme, scadenze e revoche | Non introdotto |
| Supabase Edge Function dietro rewrite | Può spostare anche l’invocazione del feed, ma richiede un altro deployment e verifica del comportamento del proxy | Evoluzione da valutare dopo le misure, non attivata |
| ISR per impostazioni matricole pubbliche | Evita l’esecuzione ordinaria del relativo handler a cache valida | Implementata e verificata localmente |

La cache privata degli ICS **non evita la Vercel Function del feed**, perché il controllo deve restare fresco. La riduzione delle invocazioni deriva principalmente dal matcher del proxy e dalle risposte pubbliche statiche. Il CDN continua a ricevere le richieste dei dispositivi. `revalidateTag` non viene presentato come una cancellazione universale della cache CDN. [Caching CDN Vercel](https://vercel.com/docs/caching/cdn-cache), [cache HTTP Vercel](https://vercel.com/docs/caching/cache-control-headers), [Storage Supabase](https://supabase.com/docs/guides/storage/serving/downloads).

## Firewall da preparare e osservare

Nessuna regola di produzione è stata cambiata. La prima fase proposta è Bot Protection in **Log**, senza challenge, e regole di sola osservazione per metodi inattesi o formato del percorso calendario non valido. Non utilizzare l’ASN GARR o il solo IP condiviso come criterio di blocco; non abilitare azioni persistenti per IP universitari.

Prima di qualsiasi azione di blocco osservare almeno 48 ore, includendo una giornata universitaria, e confrontare richieste anonime, client calendario e navigazione autenticata. Per challenge future escludere specificamente i feed e il dispatcher; non bypassare tutte le protezioni di sicurezza. Verificare anche login, crawler verificati, robots e sitemap. Non aggiungere rate limiting per IP sui calendari.

Rollback Firewall: disabilitare la sola nuova regola o ripristinare la precedente configurazione dall’audit log. Una regola in Log aggiunge visibilità e non riduce da sola il traffico. Attivare un eventuale blocco soltanto dopo approvazione, con la condizione concreta e i falsi positivi osservati. [Regole personalizzate](https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules), [Bot Management](https://vercel.com/docs/bot-management).

## Risorse e risparmio da verificare

I valori iniziali sotto sono quelli storici forniti dall’utente, la cui finestra esatta non è nota. Non vanno confrontati come se fossero lo stesso periodo del ciclo Pro osservato.

| Risorsa | Consumo iniziale | Modifiche effettuate | Risparmio previsto |
|---|---:|---|---|
| Active CPU | 4h 4m | Riuso persistente ICS, rimozione proxy pubblico, client server riusato | Meno parsing e generazioni; quantità da misurare dopo deploy |
| Function Invocations | 585.000 | Proxy soltanto privato, due API pubbliche ISR | Evitate le esecuzioni escluse e gli hit ISR; il feed conserva una funzione per richiesta |
| CDN Requests | 600.000 | Robots, indicizzazione privata corretta, piano WAF in osservazione | Nessuna riduzione garantita dei polling o dei crawler non cooperativi |
| Web Analytics | 35.000 | Montaggio unico, URL ripuliti | Nessuna percentuale attribuita; statistiche preservate |
| CDN Request CPU | 7m 53s | Matcher ristretto, manutenzione tramite rewrite | Da verificare separatamente dalla CPU delle funzioni |
| Provisioned Memory | 47,8 GB-h | Meno esecuzioni e payload più piccoli nei controlli condizionali | Da misurare; non coincide con la memoria media occupata |
| Fast Origin Transfer | 2,27 GB | 304 e HEAD senza corpo dal DB, sorgenti non scaricate su cache hit | Le risposte ICS complete continuano a trasferire il corpo |
| Fast Data Transfer | 8,91 GB | Riutilizzo di ETag e Last-Modified | Dipende dai client che inviano richieste condizionali |

Nessuna nuova dipendenza o infrastruttura a pagamento è stata aggiunta al prodotto. Supabase conserva un ICS per calendario: come ipotesi dimensionale, 1.500 file medi da 100 KiB richiedono circa 146 MiB, oltre a indici e metadati. Il valore medio reale va misurato; non è una misura del database attuale. Le nuove query e gli hash usano Supabase Pro e rimangono soggetti alle sue quote.

## Attivazione manuale e controllo del database

Il SQL completo è fornito in chat, senza migration o file SQL nella repository. Si applica all’installazione calendario già presente. Prevede:

1. Recorder nuovo e vecchio ingresso entrambi privi di revoca automatica.
2. Hash per anno/corso, tabella privata, funzioni di lettura e salvataggio con controllo delle versioni.
3. Indice univoco del token soltanto se manca un indice equivalente.
4. Aggiornamento dei due job noti: il primo conserva solo la pausa estiva, il secondo pulisce soltanto le metriche.
5. Riattivazione delle letture al rinnovo del periodo e aggiornamento del report diagnostico manuale.

Lo schema REST e lo stato delle sorgenti sono stati letti dal progetto reale. L’utente ha successivamente eseguito il SQL di aggiornamento con esito Success e la query di inventario in sola lettura, condividendone il risultato. Non sono stati esposti token, credenziali o comandi Cron completi. I corpi completi delle funzioni di produzione non sono stati letti direttamente tramite REST o automazione UI. La seguente query rimane disponibile per successivi controlli:

```sql
select jobname, schedule, active,
  command ~* 'delete[[:space:]]+from[[:space:]]+(public\.)?university_calendars' as deletes_subscriptions,
  command ~* 'cleanup|purge|expire|revoke' as needs_review
from cron.job;

select p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_functiondef(p.oid) ~* 'delete[[:space:]]+from[[:space:]]+(public\.)?university_calendars' as deletes_subscriptions,
  pg_get_functiondef(p.oid) ~* 'revoked_at[[:space:]]*=|enabled[[:space:]]*=[[:space:]]*false' as changes_access
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname ilike '%calendar%' and p.prokind='f';

select c.relname as table_name, t.tgname, p.proname
from pg_trigger t join pg_class c on c.oid=t.tgrelid
join pg_proc p on p.oid=t.tgfoid
where not t.tgisinternal and c.relname ilike '%university_calendar%';
```

Il SQL è stato applicato dall’utente e l’inventario condiviso conferma la configurazione attesa: entrambi i recorder non modificano accessi né cancellano calendari; cache, funzioni di lettura e salvataggio sono presenti; la cache ha RLS e non è leggibile da anon o authenticated. Nessuno dei tre job contiene una cancellazione diretta delle sottoscrizioni o la vecchia pulizia dei token revocati. I quattro trigger attivi sono hash delle sorgenti, rinnovo, invalidazione dello snapshot e riattivazione alla creazione. La sola funzione segnalata per modifiche agli accessi è `revoke_university_calendar_feed`, prevista per la revoca manuale. Ora resta da pubblicare il codice e verificare il funzionamento del feed dopo il deploy. Non reinstallare il precedente SQL che eliminava i calendari a giugno.

## Validazione

Sono coperti da test mirati autorizzazioni, isolamento dei proprietari, revoca manuale, rotazione e URL vuoti, controlli oltre 100 richieste senza revoca, durata indefinita, aggiornamenti di aula e docente, ETag deboli e multipli, HEAD, date italiane e pause del worker, cache e riuso dei contenuti, analytics e matcher del proxy.

Il SQL è stato eseguito due volte in PostgreSQL temporaneo PGlite sullo schema derivato dall’OpenAPI reale, con account fittizi. Sono stati verificati RLS e permessi dei nuovi oggetti, impronte, modifiche concorrenti del token, conservazione dei byte invariati, funzionamento dei due recorder senza blocco e comandi di manutenzione non distruttivi. Non è una prova di carico del database di produzione o una verifica di tutti i suoi automatismi preesistenti.

La build Next.js riconosce le due API pubbliche come statiche, con revalidate di un minuto. Con un server Supabase locale fittizio, 20 richieste successive a cache calda hanno restituito `x-nextjs-cache: HIT` con **zero nuove letture delle impostazioni e zero controlli di autenticazione**. Home, login, privacy, robots e sitemap rispondono 200; profilo anonimo reindirizza con 307 e cache privata. Il feed non valido restituisce 404 con no-store e noindex. Non è stato eseguito un deployment per verificare la CDN reale.

A cache ICS già popolata, 100 GET del test hanno eseguito **zero letture delle sorgenti e zero generazioni ICS**. La generazione di una versione nuova conserva le aule e i docenti e mantiene il formato RFC con folding UTF-8. Compatibilità Apple e Google verificata sul contratto ICS e sugli URL; iscrizione da dispositivi reali e reti differenti da verificare con la procedura seguente.

## Procedura di verifica dopo il deploy

1. Usare due account di prova Medicina/IMDP e una terza sottoscrizione da revocare manualmente. Conservare gli URL in variabili locali, senza stamparli o inserirli in screenshot e report.
2. Dal Wi-Fi universitario, da casa e da rete mobile effettuare GET e HEAD dello stesso feed. Attendere 200 con `X-Astra-Calendar-Cache: hit` dopo il primo salvataggio; ripetere con If-None-Match e ottenere 304. Un IP condiviso non cambia l’esito.
3. Iscrivere Apple Calendar e un altro client compatibile; verificare aule, docente, fuso Europe/Rome e continuità del collegamento. Molti controlli non devono disattivare il link.
4. Revocare manualmente soltanto l’account di prova: al controllo seguente devono apparire tre avvisi e sparire le lezioni. Rigenerare il link: il vecchio deve diventare vuoto, incluso il caso di un client che invia soltanto If-Modified-Since.
5. Osservare una variazione pubblicata da UniSR durante gli avvii 08/12/18. Al primo controllo dell’app successivo deve arrivare la rappresentazione aggiornata, senza attendere sei ore di cache server. Una pubblicazione invariata conserva ETag e Last-Modified. Le app mantengono i propri tempi di polling.
6. Per le sole API matricole verificare `x-vercel-cache: HIT` e l’assenza delle corrispondenti invocazioni in Observability sulle richieste successive. Verificare anche l’invalidazione dopo una modifica amministrativa. Un header da solo non dimostra il risparmio di invocazioni.
7. Sul feed aspettarsi una funzione per richiesta e nessun cache hit CDN pubblico. Verificare invece il calo di CPU per route e il riuso privato indicato dall’header.

Il codice non applica criteri per rete/IP: i test locali di isolamento confermano il comportamento del codice, non quello del Wi-Fi universitario, della rete mobile o del Firewall di produzione.

## Monitoraggio e decisione Hobby

Per 28 giorni dopo attivazione confrontare settimane equivalenti, separando produzione e preview e annotando allarmi, giorni festivi e numero di calendari attivi. Raccogliere CPU e invocazioni giornaliere per route, invocazioni del proxy, CDN Requests e cache hit rate delle API pubbliche, errori e timeout, Analytics Events, successi delle pubblicazioni UniSR e quantità di ICS effettivamente rigenerati. Le colonne `generated_at` e gli hash della nuova tabella permettono controlli aggregati senza un nuovo servizio di log.

Come proiezione aritmetica, ripetere su 30 giorni i circa 7,5–8 giorni osservati darebbe **13–14 ore di CPU, 1,8–1,9 milioni di invocazioni e 1,19–1,27 milioni di richieste CDN**. Non è una previsione del codice ottimizzato: incorpora il traffico e il picco del periodo iniziale, senza una crescita ulteriore. Il dato storico di 25.000 CDN Requests/giorno corrisponderebbe invece a 750.000/mese; la differenza richiede osservazione, non una scelta arbitraria del valore più conveniente.

Hobby include 4 CPU-h, un milione di invocazioni e richieste CDN, 360 GB-h di memoria, 100 GB di trasferimento dati, 10 GB origin e 50.000 eventi Analytics. È riservato all’uso personale non commerciale: per un servizio di associazione va confermata anche l’idoneità contrattuale. [Piano Hobby](https://vercel.com/docs/plans/hobby).

Con Fluid Compute la documentazione corrente indica un massimo di 300 secondi e 2 GB su Hobby. I worker ASTRA impostano 60 secondi e non richiedono il massimo Pro. I Cron Vercel Hobby consentono esecuzioni giornaliere, ma ASTRA usa Supabase Cron: le tre sincronizzazioni non dipendono dal limite dei Cron Vercel. [Limiti funzioni](https://vercel.com/docs/functions/limitations), [Cron Vercel](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing), [Supabase Cron](https://supabase.com/docs/guides/cron).

WAF e Bot Protection non richiedono necessariamente Pro; Hobby ha tre regole personalizzate e una regola di rate limiting, Pro ne offre molte di più. Le chiavi di conteggio incluse su entrambi sono IP e JA4: non equivalgono a un’identità affidabile dello studente, quindi non sono state usate per bloccare le reti condivise. [Limiti WAF](https://vercel.com/docs/vercel-firewall/vercel-waf), [rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).

Per considerare il downgrade richiedere una proiezione misurata stabilmente sotto il 70% di ciascuna quota, poi verificare anche uno scenario di crescita del 30% e i picchi. Il 70% è un criterio prudenziale scelto per questo audit, non un limite Vercel. Se il numero delle richieste CDN rimane elevato, l’ottimizzazione CPU da sola non basta. Fino a queste verifiche **conviene mantenere Vercel Pro**. Nessun downgrade è stato eseguito.

## Limiti residui e rollback

Il feed conserva una RPC di autorizzazione e un contatore per richiesta: non è distribuzione gratuita o senza backend. Due istanze fredde possono generare contemporaneamente la stessa versione prima che sia salvata; il controllo dell’impronta impedisce di pubblicare una versione obsoleta, ma non è un lock distribuito del rendering. Le pubblicazioni dei corsi possono completarsi in momenti diversi. Un errore del controllo del token restituisce 503 senza servire una copia potenzialmente revocata.

I risultati economici e della CDN reale richiedono il deploy e il periodo di osservazione. L’inventario restituito dall’utente controlla oggetti, permessi e istruzioni SQL riconoscibili; non sostituisce una verifica funzionale del feed in produzione. Nessun token reale è stato stampato o richiamato nei test e nessuna sottoscrizione reale è stata revocata o riattivata dall’agente.

Rollback applicativo: ripristinare il deployment precedente soltanto dopo aver valutato che quel codice applicava ancora la scadenza dei feed a giugno. Il SQL dei recorder senza revoca e dei job non distruttivi deve rimanere. La cache nuova può essere lasciata inutilizzata senza esporla o eliminare utenti. Per disattivare soltanto il percorso ottimizzato, preparare una modifica di codice che salti la RPC nuova e utilizzi il percorso legacy già autorizzato; non riattivare il vecchio blocco automatico o la pulizia delle sottoscrizioni.

## Esito dei controlli automatici

Build e TypeScript completati. Suite complessiva: 163 test superati. Lint senza errori, con 19 avvisi preesistenti nelle altre pagine. Verifica SQL e smoke HTTP locale superati.

## File modificati

- `app/(auth)/layout.tsx`
- `app/(site)/layout.tsx`
- `app/(site)/profile/calendario-universita/_components/calendar-builder.tsx`
- `app/(site)/profile/calendario-universita/_components/feed-usage-monitor.tsx`
- `app/(site)/profile/calendario-universita/_lib/delivery.ts`
- `app/(site)/profile/calendario-universita/_lib/feed-usage-types.ts`
- `app/(site)/profile/calendario-universita/_lib/feed-usage.ts`
- `app/(site)/profile/calendario-universita/_lib/ical.ts`
- `app/(site)/profile/calendario-universita/_lib/revocation-notice.ts`
- `app/(site)/profile/calendario-universita/_lib/server.ts`
- `app/api/admin/matricole/course-settings/route.ts`
- `app/api/admin/matricole/settings/route.ts`
- `app/api/calendars/university/[token]/route.ts`
- `app/api/matricole/course-settings/route.ts`
- `app/api/matricole/status/route.ts`
- `app/api/university-calendar/route.ts`
- `app/api/volunteer-interest/route.ts`
- `app/layout.tsx`
- `app/maintenance/layout.tsx`
- `app/robots.ts`
- `app/sitemap.ts`
- `components/site-analytics.tsx`
- `docs/university-calendar.md`
- `docs/vercel-audit-2026-11-11.md`
- `lib/admin-users-server.ts`
- `lib/analytics.ts`
- `lib/matricole/invalidate-public-settings.ts`
- `lib/matricole/public-settings.ts`
- `lib/supabase/server.ts`
- `next.config.ts`
- `package.json`
- `proxy.ts`
- `tests/infrastructure/audit.test.mjs`
- `tests/university-calendar/access.test.mjs`
- `tests/university-calendar/delivery.test.mjs`
- `tests/university-calendar/feed-usage.test.mjs`
- `tests/university-calendar/feed.test.mjs`
- `tests/university-calendar/revocation-notice.test.mjs`
