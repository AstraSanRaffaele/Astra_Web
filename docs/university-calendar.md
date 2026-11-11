# Calendario universitario UniSR

## Calendari docenti riservati al proprietario

Il pulsante **Calendari docenti** nella pagina personale apre
`/profile/calendario-universita/docenti`. Pagina e API verificano l’account
confermato `scopeledoardo@gmail.com` con lo stesso controllo del monitoraggio;
il solo ruolo admin non concede l’accesso. I calendari dei docenti sono separati
dal limite di un calendario personale degli studenti.

La ricerca usa `Referente=cognome`, `CDS_ID=0`, `ANNO_CORSO=0` e solo lezioni:
una richiesta per data su tutti i corsi, dall’avvio al 15 giugno. Il nome completo
viene verificato sui risultati, anche se UniSR lo scrive cognome/nome; omonimi
con nomi aggiuntivi non vengono inclusi. Il parser conserva il corso di provenienza,
l’aula, il docente e la linea e gestisce il suffisso pubblico `Referente`.
I due codici di ciascun corso vengono raggruppati tramite l’elenco ufficiale.
Nome e cognome non permettono di distinguere due docenti perfettamente omonimi:
in quel caso il proprietario deve controllare corsi e anteprima prima di confermare.

Il terminale mostra log persistiti e avanzamento reale. L’importatore salva ogni
quattro date, usa lease e blocchi di massimo 24 giorni, conserva l’ultima
pubblicazione completa durante errori e riprende dal cursore salvato. La pagina
interroga lo stato ogni tre secondi durante un job; un worker riservato accelera
la ricerca aperta, mentre Supabase Cron la continua anche dopo la chiusura.
Non vengono mostrati segreti, token del dispatcher o intestazioni di rete nei log.

Dopo una ricerca completa il proprietario conferma i corsi rilevati e può
aggiungere manualmente quelli le cui lezioni non sono ancora pubblicate.
Le associazioni restano quelle confermate nell’anno accademico: non vengono
eliminate per assenza temporanea di lezioni e non parte una nuova ricerca
automatica dei corsi. **Ripeti ricerca dei corsi** esegue una nuova scoperta
esplicita conservando il link e l’ultima copia pubblicata fino alla conferma.

Per Medicina, Medicina 2, Medicina 3 e IMDP la lettura usa direttamente le
sorgenti condivise complete degli studenti, su tutti gli anni e le linee.
Se tutti i corsi confermati hanno una copia completa del periodo, il docente non
produce ulteriori richieste UniSR. Per corsi non coperti viene usata una lettura
filtrata per docente su tutti i corsi, mantenendo soltanto quelli confermati;
non si scarica l’intero orario di ciascun corso aggiuntivo. I calendari di docenti
diversi hanno importazioni separate, mentre lo stesso docente nell’anno viene
riutilizzato tramite un vincolo univoco. Gli aggiornamenti aggiuntivi usano
`next_university_calendar_refresh`, quindi gli stessi slot 08:00, 12:00, 18:00
nei feriali e le stesse pause estive/weekend degli studenti.

Il feed `/api/calendars/teachers/[token]` riusa il serializzatore ICS con aule,
fuso Europe/Rome, UID stabili, controllo ETag/Last-Modified e cache privata
persistente. Una lezione contemporanea nella stessa aula pubblicata per più
corsi/linee è un solo evento con le linee nella descrizione. Lezioni con aule
diverse restano distinte per consentire il controllo di eventuali sovrapposizioni.
Gli eventi dei docenti riportano materia nel titolo, data/orario nei relativi campi,
aula ed edificio nel luogo e solo le linee nella descrizione. Per le lezioni senza
linea la descrizione è assente. Non contengono URL o link, nemmeno
alla fonte UniSR; il formato dei calendari degli studenti resta invariato.
Ogni richiesta verifica il token corrente: nessuna cache pubblica può aggirare
un’eliminazione. Un errore DB restituisce 503, conservando gli eventi nelle app.

**Elimina link** rimuove il token, svuota il vecchio abbonamento alla prossima
lettura dell’app e sospende i job dedicati, conservando la configurazione. Un
nuovo link usa sempre un token differente. **Elimina tutti i dati del docente**
cancella la riga con configurazione, lezioni, cache, log, corsi e lease. Worker in
corso non possono più salvare e richieste già accodate non possono più reclamarla.
Le richieste HTTP già partite possono terminare, ma non ricreano dati né avviano
il blocco successivo. Le sorgenti degli studenti restano condivise e disponibili.
I vecchi URL docenti restituiscono un ICS vuoto senza mantenere una cronologia
personale dei token eliminati. Non ci sono revoche automatiche né inviti fittizi.

Attivazione: applicare in Supabase il SQL fornito in chat, dopo quello dell’audit
della cache. Aggiunge solo la tabella privata `university_teacher_calendars`,
le relative funzioni service-only e il job `astra-teacher-calendars`.
Il job controlla la coda ogni minuto feriale e usa la configurazione e il segreto
già esistenti, senza modificare i job e gli URL degli studenti. Non eseguire
SQL dal repository: non vengono aggiunte migration o procedure di setup.

Verifiche: fixture pubblica UniSR del 11 novembre 2026 (Paola Falletta), test
di selezione, API, worker, cache, cancellazione e isolamento owner; SQL installato
due volte in un database PostgreSQL locale e verificato anche per lease obsoleti,
revoca, rigenerazione e cancellazione durante il lavoro. I test non effettuano
scritture sul database di produzione.
La pagina di prova locale risponde correttamente; la verifica visiva interattiva
resta da completare sul browser dell’utente: nella sessione di lavoro il provider
browser non era disponibile e l’app Firefox non esponeva il contenuto della pagina.

## Organizzazione dei file

La sezione è raccolta in `app/(site)/profile/calendario-universita/`:
`page.tsx` contiene la pagina, `_components/` i componenti e i loro stili,
`_lib/` la configurazione, i filtri e le funzioni condivise del calendario.
Le cartelle con prefisso `_` non creano percorsi pubblici.

I gestori HTTP sono nei rispettivi `route.ts` sotto `app/api/`:
`university-calendar/` per lettura e modifica, `university-calendar/preview/`
per l’anteprima, `calendar-sync/` per il worker e `calendars/university/[token]/`
per gli abbonamenti. URL, token e configurazione Supabase restano gli stessi.

## Accesso e uso

La sezione `/profile/calendario-universita` si apre dal pulsante nella scheda calendario
sotto la panoramica account. Tutti gli account confermati con profilo esistente,
iscrizione a Medicina e Chirurgia o IMDP possono usarla.
Gli admin mantengono l’accesso indipendentemente dall’indirizzo email e dal corso
salvato nel profilo. Lo stesso controllo si applica alle API.

1. Scegli Medicina e Chirurgia oppure International MD Program (IMDP) e anno.
  La lettura parte dal giorno corrente in Italia.
2. Leggi il portale UniSR, scegli una delle linee rilevate per il corso in tutti gli anni e le attività
  senza linea da includere. IMDP non prevede linee: tutte le lezioni dell’anno scelto
  sono incluse automaticamente, senza selezionarle singolarmente.
  L’anteprima mostra i prossimi sette giorni; la selezione degli elettivi e delle
  attività senza linea comprende già tutte le settimane pubblicate fino al 15 giugno.
3. Crea il calendario: il periodo va automaticamente da oggi al 15 giugno successivo
  (incluso), senza chiedere date. Se il 15 giugno è già passato, usa l’anno seguente.
4. Il link è subito disponibile se esiste una copia salvata, anche parziale.
  Le lezioni arrivano automaticamente sullo stesso link al completamento della lettura.
  La pagina usa un avviso generico sugli ultimi orari salvati, senza distinguere
  copie complete e parziali.
  Gli elettivi possono essere modificati anche in seguito dalla scheda del calendario.
5. Per Apple, copia il link in **Calendario → File → Nuovo abbonamento calendario**
  su Mac, oppure usa il pulsante **Calendario Apple**.
6. Per Google, da un computer premi **Google Calendar**: il pulsante copia lo stesso
  link HTTPS e apre **Impostazioni → Aggiungi calendario → Da URL**. Incolla il link
  e premi **Aggiungi calendario**. Se la copia automatica non riesce, usa **Copia link**
  o seleziona manualmente il campo. Non usare l’importazione di un file statico.

È un abbonamento ICS, non un’importazione statica. Il link è personale: chi lo possiede
può leggerlo. Disattivare il calendario sospende il link; rigenerarlo revoca quello
precedente e richiede un nuovo abbonamento su Apple o Google. Entrambi gestiscono il
proprio intervallo di scaricamento; su Mac va scelto nelle impostazioni dell’abbonamento.

Quando il calendario ha un link utilizzabile, la guida è sempre visibile a destra
della scheda su desktop, senza pulsanti di apertura o chiusura. Su mobile resta
sotto la scheda, richiamabile dalla frase «Per aggiungerlo, segui la guida», in cui
«segui la guida» è evidenziato come link. Comprende Mac, iPhone/iPad e Google Calendar.
La prima apertura automatica su mobile attende un link utilizzabile, anche da una copia parziale;
resta in attesa anche dopo un ricaricamento della pagina nello stesso browser.
Un indicatore locale per ID calendario memorizza `pending` oppure `seen`, senza
salvare il link o il token. Se lo spazio locale è bloccato, la guida funziona comunque
nella pagina corrente. Le modifiche dei filtri non riaprono la guida automaticamente.

La frequenza consigliata nelle app è **6 ore**, oppure l’intervallo selezionabile
più vicino e inferiore a 6 ore. Su Mac la guida indica il menu dell’aggiornamento
automatico dell’abbonamento. Su iPhone/iPad indica la frequenza di scaricamento
dell’account, solo se disponibile, specificando che può riguardare altri account.
Google gestisce autonomamente la frequenza degli abbonamenti da URL: la guida
non offre un’impostazione fittizia e non promette aggiornamenti entro 6 ore.
Le istruzioni rimandano alla documentazione Apple e Google consultata il 27 ottobre 2026.
La procedura iPhone segue anche gli screenshot forniti dall’utente: copia del link,
icona Calendari in basso, aggiunta dal fondo dell’elenco, voce con iscrizione,
campo Nome evento, scelta di Account → iCloud e conferma con la spunta rossa
in alto a destra. La verifica finale richiede la dicitura «Iscrizione effettuata»
e il calendario selezionato. La frequenza resta descritta separatamente dalle
operazioni mostrate nella schermata di iscrizione.

## Colori e scadenza

I colori distinguono le materie solo nell’anteprima ASTRA e nelle attività senza linea,
indipendentemente dal docente. Ogni account ha un unico calendario e un unico link
per Apple e Google: il feed non imposta colori e non offre abbonamenti per materia.
I vecchi URL con `?subject=...` restituiscono 404.
Le conferme e gli errori di copia compaiono accanto al pulsante usato.
L’avviso sull’aggiornamento automatico descrive lo stato reale del servizio.

Il 15 giugno è l’ultimo giorno del periodo delle lezioni, non la scadenza
dell’abbonamento. I token validi restano attivi anche dopo questa data; l’ultima
rappresentazione ICS viene conservata nella cache privata. Le API non nascondono
più i calendari al cambio d’anno e permettono di rinnovare il periodo mantenendo
lo stesso URL. La rigenerazione esplicita e la disattivazione restano possibili
anche in estate. I token già revocati non vengono riattivati.

Le letture UniSR restano in pausa nel weekend e dal 16 giugno al 31 agosto.
Questo riguarda la raccolta dei nuovi orari, non l’accesso agli abbonamenti.
Il SQL dell’audit fornito in chat sostituisce il comando del job
`astra-university-calendar-cleanup`: conserva la sola pausa estiva del dispatcher,
senza cancellare sottoscrizioni o token revocati. Il job dei contatori mantiene
solo i 14 giorni di metriche e conserva i riferimenti necessari ai vecchi URL.
Il trigger di rinnovo riattiva il dispatcher quando un calendario esistente
viene portato al nuovo anno, oltre al trigger di creazione già installato.
Le date restano calcolate in Europe/Rome.

## Pagina utenti e lancio

La pagina richiede un account confermato e un profilo esistente. Il campo `locked`
non viene letto né usato per decidere l’accesso, per nessun utente.
Il pulsante **Crea il tuo calendario** è attivo per tutti gli admin e per gli utenti
ordinari iscritti a Medicina e Chirurgia o IMDP.
Gli altri utenti ordinari non vedono la scheda.
Il flag condiviso `PUBLIC_CALENDAR_ENABLED` in `app/(site)/profile/calendario-universita/_lib/config.ts`
è `true`: abilita pagina, letture, anteprime e creazioni per gli studenti idonei,
comprese le richieste dirette. Gli admin usano la stessa pagina e le stesse API personali,
senza etichette di anteprima riservata.
La precedente pagina e le API dedicate sotto `/admin` sono state rimosse.

Ogni utente vede e gestisce soltanto i calendari
associati al proprio account. Il server ricava il proprietario dalla sessione e filtra
ogni lettura e modifica per `owner_id`; nessun identificativo inviato dal browser può
cambiare proprietario. È previsto un solo calendario per account, anche per l’admin. Le verifiche manuali leggono la copia condivisa e non avviano nuove letture UniSR. La creazione usa una funzione SQL con limite e
idempotenza nella stessa transazione, anche con richieste simultanee da più schede.
Un indice univoco su `owner_id` applica il limite anche nel database. Il calendario
può essere modificato per cambiare corso, anno e linea mantenendo il proprio link.
Ogni creazione o modifica dei filtri ricalcola il periodo automatico sul server;
le date eventualmente inviate dal browser non sono usate.

## Attivazione online

La sincronizzazione condivisa è compatibile con Vercel Hobby e Supabase Pro.
La capacità per il lancio pubblico va misurata sul progetto effettivo.
Il progetto usa già `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
e `SUPABASE_SERVICE_ROLE_KEY`: quest’ultima deve essere configurata su Vercel
esclusivamente come variabile server, senza prefisso `NEXT_PUBLIC_`.

1. Nel SQL Editor del progetto Supabase collegato, con ruolo `postgres`, incollare
  il codice SQL completo fornito in chat. Le query non sono salvate nella repo.
  Per aggiungere IMDP a un’installazione esistente, eseguire anche il SQL in chat
  che aggiunge `imdp` ai corsi ammessi nelle tre tabelle del calendario.
  Gli account devono essere confermati e avere un profilo presente: Medicina/IMDP
  per gli studenti, oppure ruolo `admin`.
  Se esistono più calendari per un account, il codice si interrompe senza cancellarli:
  occorre scegliere quale conservare prima di applicare il limite di uno.
2. Installare il SQL aggiornato dell’audit e pubblicare il codice su Vercel.
  Il job di pulizia non deve più cancellare le sottoscrizioni.
3. Verificare il dominio `site_url` della configurazione prima di creare calendari:
  dal 1° settembre la prima creazione abilita il servizio e il job automaticamente.
  L’accesso degli studenti è già abilitato dal flag pubblico nel codice.

4. Accedere con un account Medicina/IMDP confermato, aprire il calendario dal profilo, leggere gli orari, scegliere anno e, per Medicina, linea e
  creare il calendario. Attendere l’importazione completa e controllare il link con
  Calendario Apple o Google Calendar.
5. Verificare in Supabase Cron che il job `astra-university-calendar` sia attivo,
  che `last_synced_at` nella tabella `university_calendar_sources` avanzi e che `sync_error` resti vuoto. `last_dispatch_at`
  indica l’invio della richiesta, non il suo successo. Gli esiti HTTP si trovano
  in `net._http_response`; non esportare l’header di autorizzazione dai log.

Verificare che `astra-university-calendar-cleanup` contenga soltanto la pausa estiva
e che nessun altro job o trigger cancelli o disattivi sottoscrizioni valide.

Per sospendere subito gli aggiornamenti: impostare `enabled = false` nella configurazione.
Una nuova creazione durante il periodo attivo li riabilita automaticamente.
I link continuano a servire l’ultima versione completa. Per annullare anche il job:
`select cron.unschedule('astra-university-calendar');`.

Le tabelle hanno RLS abilitata e nessuna policy per `anon`/`authenticated`.
Solo il server con `service_role` le consulta dopo l’autorizzazione, oppure mediante
il token casuale del singolo abbonamento. Il dispatcher usa un segreto casuale separato,
conservato in una tabella non accessibile ai client. Non servono nuove chiavi pubbliche.
L’autorizzazione e il limite per utente sono già predisposti. Il lancio pubblico
è abilitato nel codice; monitorare la capacità della sincronizzazione e il carico dei feed dopo la pubblicazione.

## Lettura e aggiornamenti

Il sito ufficiale espone una pagina HTML ASP pubblica. I filtri devono essere inviati
con POST; includono `lezioni=ok` ed escludono `esami`. I due codici ufficiali per ogni
corso vengono consultati perché UniSR suddivide le coorti in record con nomi uguali.
La risposta è decodificata come Windows-1252, salvo un charset esplicito.
Data, corso, struttura e completezza della risposta sono verificati prima dell’importazione.
L’importatore interroga `ANNO_CORSO=0` (tutti gli anni) per proporre tutte le linee
pubblicate del corso. L’anteprima legge dalla cache soltanto l’anno scelto:
mostra le lezioni dei prossimi sette giorni e propone subito gli elettivi di tutto
il periodo fino al 15 giugno, senza consultare UniSR nuovamente per ciascun utente.
Per IMDP si consultano `10124` e `10321`: nelle pagine ufficiali verificate il
26, 28 e 30 ottobre 2026, la prima voce contiene gli anni 3–6, la seconda gli anni
1–2. Nessuna delle lezioni verificate ha una linea. Il filtro personale IMDP usa
solo l’anno e il periodo; non richiede l’opt-in delle attività prive di linea.
Il campo obbligatorio `line` rimane internamente `COMUNE` per compatibilità con il
database, senza comparire nella pagina o nel feed. `included_subjects` è vuoto per IMDP.

Gli orari sono condivisi per corso, non importati per ogni persona. Le due voci
ufficiali del corso vengono consultate con `ANNO_CORSO=0`: una lettura comprende
tutti gli anni e tutte le linee. Esistono al massimo quattro importazioni attive:
le tre di Medicina in italiano e una per IMDP, condivisa da tutti i suoi studenti.
`university_calendar_sources` conserva periodo, avanzamento, errori e lease;
`university_calendar_source_years` contiene sei copie pubblicate, una per anno.
Le tre voci italiane sono coorti dello stesso percorso: per esempio le lezioni di
secondo anno, linea rossa, sono nella terza voce, mentre gli elettivi comuni sono
nella prima. `readSharedSource` unisce la sorgente richiesta alle copie pubblicate
compatibili delle altre due, deduplicando gli eventi prima del filtro anno/linea.
Questo vale per anteprima, scheda personale e feed ICS, senza chiamate UniSR per
singolo utente e senza cambiare token o scelte già salvate. Le coorti supplementari
non ancora pubblicate o di un altro periodo vengono escluse; gli errori di lettura
non producono un feed incompleto. IMDP resta separato. Le importazioni condivise
e la loro pianificazione non cambiano.

Il modulo iniziale carica corso, anno, linea, nome ed elettivi già salvati; rileggere
gli orari conserva le caselle selezionate. Anche un salvataggio dalla scheda degli
elettivi aggiorna la selezione del modulo, evitando che un successivo aggiornamento
la cancelli. L’opzione solo elettivi spiega che esclude le lezioni di linea. Il
conteggio per linea sull’intero periodo segnala e blocca combinazioni prive di
lezioni quando la lettura è completa; le copie salvate nel weekend restano utilizzabili.

I record personali conservano filtri e token, senza duplicare le lezioni. API e feed
leggono solo l’anno necessario. Per Medicina l’anteprima legge l’intero periodo
per costruire la selezione degli elettivi, restituendo al browser solo la lista
delle attività e le lezioni della settimana. I metadati della cache forniscono
comunque le linee di tutti gli anni. Per IMDP basta la settimana, senza selezione elettivi.
Una prima anteprima può scaldare la cache per quel corso. Nei giorni feriali la
selezione Medicina attende la copertura dell’intero periodo, così non conferma
una lista limitata alla prima settimana. Le anteprime simultanee
condividono la lease; una risposta 202 indica di attendere il blocco già in corso.

La prima creazione prepara la sorgente e riattiva il servizio. Poi gli aggiornamenti
partono **dal lunedì al venerdì alle 08:00, 12:00 e 18:00 Europe/Rome**,
rispettando l’ora legale. Il sabato e la domenica non vengono avviate letture
UniSR, nemmeno per una prima anteprima o per completare un’importazione.
I feed e le anteprime già presenti nella cache continuano a funzionare.
Nel weekend l’avviso della pausa rimane sempre visibile, ma il pulsante **Usa gli orari salvati**
permette di creare il link dalla copia disponibile, completa o parziale, senza avviare worker.
Nel weekend le lezioni e gli elettivi usano tutti i giorni interamente salvati dal
cursore, anche oltre la settimana mostrata, senza avviare nuove letture. La copertura
parziale resta un dettaglio interno: la pagina mostra lo stato «Attivo» e spiega solo
che il calendario usa gli ultimi orari salvati e si aggiorna automaticamente.
Sono validi anche giorni salvati senza lezioni. Se non ci sono dati salvati che coprano
almeno il giorno corrente, la pagina invita a riprovare lunedì; anche le API impediscono
di creare un link inutilizzabile o cambiare corso verso una sorgente non disponibile.
Il link parziale resta valido anche lunedì, mentre l’importazione prosegue, e viene
completato automaticamente con la pubblicazione condivisa, mantenendo token e UID.
I calendari già completi conservano la loro copia durante letture parziali o guasti.
Le lezioni restano nelle sorgenti condivise: la creazione non le duplica nei record personali.
Il worker ricontrolla il giorno anche prima di ogni richiesta alle due coorti UniSR:
una richiesta già inviata può terminare, ma dopo mezzanotte non parte la successiva
e non viene pubblicato il blocco. Le lezioni con data nel weekend, se pubblicate,
restano incluse nel calendario; è sospesa la lettura della sorgente, non il filtro degli eventi.
`next_university_calendar_refresh` calcola il prossimo orario italiano. Il job controlla
una volta al minuto nei giorni feriali UTC; il controllo nel dispatcher usa sempre
Europe/Rome e non invia richieste prima delle 08:00 italiane. Invia al massimo una richiesta per corso disponibile, solo
se ci sono calendari attivi e lavoro dovuto. Un avvio puntuale non equivale a una
pubblicazione istantanea: ogni importazione procede fino al 15 giugno in blocchi
di massimo 24 giornate, quattro lette contemporaneamente, entro il budget della
richiesta. Il dispatcher prosegue i blocchi al minuto fino al completamento.

La pubblicazione delle sei annate è atomica. Durante una lettura o un guasto continua
a funzionare l’ultima copia completa. Il worker salva solo con la lease valida;
un errore conserva il progresso e programma un tentativo dopo dieci minuti.
I vecchi link mantengono i propri dati fino alla prima pubblicazione condivisa;
solo allora vengono rimosse le copie personali precedenti. Un risultato vuoto
confermato elimina correttamente le lezioni cancellate. Le richieste personali di
verifica, le modifiche dei filtri e lo scaricamento ICS non rileggono UniSR.
Il browser controlla il progresso iniziale ogni 15 secondi e non esegue worker;
nel weekend il controllo automatico del progresso è sospeso.

Il SQL completo in chat include l’abilitazione IMDP e la pausa del weekend.
Conserva le implementazioni precedenti di claim, save e dispatcher sotto nomi
`*_before_weekend_pause`, invocate solo dalle rispettive funzioni protette.
Le implementazioni interne non sono eseguibili nemmeno da `service_role`;
le funzioni pubbliche restano utilizzabili solo dal server autorizzato.
Il job di pulizia e l’attivazione/disattivazione stagionale esistenti sono conservati.

Il feed ICS conserva gli UID quando cambia l’aula o l’orario della stessa lezione.
La descrizione include docente, anno, linea (se prevista), aula e fonte UniSR;
non contiene edificio, link Teams/lezione online o indicazioni per raggiungere l’aula.
Il campo luogo conserva edificio e aula. Il credito a Edoardo Scopel, Francesco Cerri
e Filippo Genoni compare in piccolo solo in fondo alla pagina ASTRA, mai nel feed.
Il calendario usa Europe/Rome e propone alle app un intervallo di consultazione di sei ore,
tramite `REFRESH-INTERVAL` e `X-PUBLISHED-TTL`; Apple e Google scelgono comunque
quando scaricare il link.

Il periodo automatico può coprire fino a 366 giorni inclusi: il vincolo sulle date
del database deve consentire una differenza massima di 365 giorni, tramite la query
fornita in chat.

Monitorare il carico dei feed e i tempi effettivi delle importazioni condivise. Il limite personale
di creazione è già applicato nella funzione SQL.

## Verifiche

### Monitoraggio degli accessi ai link

La dashboard contiene **Accessi calendario** (`/admin/accessi-calendario`).
Pagina e API sono riservate all’account verificato `scopeledoardo@gmail.com`,
non al generico ruolo admin. Non usano il campo `locked`.
I contatori si attivano con il SQL fornito in chat, senza migration nella repository.
Il pannello filtra oggi o ultimi 7 giorni, cerca il proprietario e mostra 25 link per pagina.
L’aggiornamento SQL dell’ordinamento, fornito in chat, dispone tutti i link per numero
totale di accessi decrescente nel periodo selezionato, prima della paginazione.
Il picco giornaliero viene usato come criterio secondario a parità di accessi.

Ogni GET/HEAD per un link riconosciuto registra un contatore giornaliero e l’ultima
consultazione, separando risposte con file, 304 invariati, HEAD ed errori.
La registrazione avviene con `after` e un timeout breve: guasti al monitoraggio
o attivazione SQL mancante non impediscono lo scaricamento del calendario.
Il riferimento del link è SHA-256; non si salvano token, URL, IP, IMEI o
user-agent completi. Le categorie Apple/Google/browser/altro sono solo quelle
dichiarate dal client e non identificano dispositivi o persone.
I conteggi vengono conservati per 14 giorni. Non esiste uno storico retroattivo.

Non esistono soglie automatiche di revoca per numero di richieste, inattività
o fine del periodo delle lezioni. Il recorder `record_university_calendar_feed_access`
registra solo contatori. Il SQL aggiorna anche il precedente
`record_university_calendar_feed_request` per renderlo un semplice alias, senza
disattivazioni automatiche. GET 200, GET 304, HEAD ed errori restano distinguibili.
I token già revocati restano revocati finché l’utente genera un nuovo link.
Il pannello mantiene la selezione manuale a 100 accessi e la revoca con conferma.

La scheda **Da gestire** esclude i link revocati; la scheda **Revocati** li raccoglie
per sette giorni esatti dalla revoca, anche dopo la rigenerazione e senza accessi
nel periodo scelto. Mostra se l’utente ha effettivamente generato un nuovo token,
confrontando il riferimento revocato con il token corrente, e la data della revoca.
Dopo sette giorni la voce scompare dall’elenco, ma il blocco del vecchio URL resta
valido fino alla scadenza del calendario: non si cancellano i riferimenti necessari
a restituire un feed vuoto ai vecchi abbonamenti. In quest’ultimo caso i contatori valgono zero e non si inventa
una data di ultima consultazione. La funzione SQL
a quattro parametri filtra lo stato prima della paginazione; la precedente versione
a tre parametri resta disponibile per compatibilità durante la pubblicazione.

Restano disponibili **Svuota e revoca** e **Revoca selezionati**, con conferma
esplicita, per la revoca manuale. Le caselle consentono di selezionare fino a 25 utenti della
pagina corrente; seleziona tutti comprende solo i link correnti non ancora revocati.
**Seleziona con 100+ accessi** seleziona i link revocabili di quella pagina con almeno
100 GET riusciti in una singola giornata del periodo scelto. Il pulsante seleziona
soltanto; nessun conteggio esegue una revoca automatica.
Cambiare pagina, ricerca, periodo o scheda azzera la selezione. L’API convalida
l’intera lista prima di modificarla, elimina i duplicati e riusa la funzione SQL
esistente con l’identità verificata dell’operatore. Esegue al massimo cinque revoche
contemporanee, con timeout breve e un risultato per link: un errore non nasconde
le revoche riuscite. I link falliti rimangono selezionati se sono ancora revocabili.
I link riusciti passano alla scheda Revocati. L’aggiornamento SQL del limite e del
report viene fornito in chat, senza migration nella repository.
La funzione SQL verifica anche l’identità dell’operatore e blocca richieste obsolete.

Il link revocato restituisce un ICS con tutte le lezioni rimosse e tre avvisi
giornalieri: il giorno della revoca in Italia e i due successivi. Gli avvisi sono
eventi per tutta la giornata, non bloccano la disponibilità e non inviano inviti.
Titolo e testo provengono dalla stessa funzione usata nell’avviso del sito: il motivo
`daily_limit` identifica una precedente regola automatica ora rimossa;
includono il collegamento alla pagina del calendario. Date, UID e timestamp restano
stabili nei successivi aggiornamenti. Il creatore può generare un nuovo token
sullo stesso calendario, mantenendo il limite di uno per account.
La rigenerazione rimuove anche i tre avvisi dal vecchio URL: il feed passa a un ICS
vuoto con un ETag diverso, evitando un 404 che potrebbe lasciare eventi nelle app.
Entrambi i cambiamenti dipendono dal successivo aggiornamento di Apple/Google e
non eliminano copie importate manualmente. Il motivo della revoca viene conservato
nel record revocato. Il riferimento del token resta disponibile anche dopo la rigenerazione.
Il vecchio URL continua a restituire un calendario vuoto dopo la rigenerazione:
si conserva solo il suo hash fino alla scadenza del calendario. Le fonti UniSR
condivise e gli altri calendari non vengono modificati. L’eliminazione esplicita del calendario
elimina anche contatori e riferimenti dei link revocati.

I conteggi non dimostrano una condivisione. L’autenticazione legata agli account
Apple/Google richiede un’integrazione separata.

`npm run test:calendar` verifica i dati reali UniSR salvati come fixture, i filtri,
l’esclusione degli esami, il formato ICS, gli UID e la conservazione del feed durante
import parziali/falliti. Comprende anche l’accesso pubblico di Medicina/IMDP, gli admin,
la chiusura del flag pubblico e l’isolamento dei calendari tra utenti.
Controllare inoltre TypeScript, lint della sezione e build di produzione.
Le query del database, il job e l’abbonamento Apple richiedono una verifica sul servizio effettivo.

Riferimenti: [orari UniSR](https://orario.unisr.it/),
[Supabase Cron](https://supabase.com/docs/guides/cron),
[pg_net](https://supabase.com/docs/guides/database/extensions/pg_net),
[limiti Vercel Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing),
[abbonamenti Apple](https://support.apple.com/it-it/guide/calendar/icl1022/mac),
[abbonamenti Google](https://support.google.com/calendar/answer/37100?hl=it).


## Distribuzione persistente degli ICS

Il SQL dell’audit aggiunge `university_calendar_deliveries`, con RLS e accesso
esclusivo del server. Una rappresentazione contiene ICS, ETag, Last-Modified,
hash dei contenuti e impronte delle impostazioni e delle sorgenti pubblicate.
Un hash viene calcolato per anno/corso quando vengono salvati gli eventi, non
per ciascuna richiesta di un dispositivo.

`read_university_calendar_delivery` verifica sempre token, abilitazione e revoca
prima di restituire un contenuto salvato. A cache valida non vengono scaricati
le tre sorgenti Medicina, selezionate nuovamente le lezioni o rigenerato l’ICS.
GET condizionali e HEAD possono evitare anche il trasferimento del corpo dal database.
Le risposte restano `private, no-store` su browser e CDN per conservare la revoca
al prossimo controllo. La cache privata riduce il lavoro, non elimina l’invocazione
Vercel del singolo feed e non identifica persone o dispositivi.

Una pubblicazione con eventi diversi per il proprio anno modifica l’impronta.
La prima richiesta successiva prepara la nuova versione e la memorizza con un
controllo atomico dell’impronta e del token. Se cambiano soltanto lezioni escluse,
si riusano corpo, ETag e Last-Modified precedenti. I normali controlli successivi
riusano questa versione. Non si attende un TTL di sei ore per rendere disponibili
le modifiche. Le pubblicazioni senza variazioni non cambiano l’impronta.
Una nuova sottoscrizione ancora in importazione conserva il percorso di anteprima
parziale già esistente fino alla prima pubblicazione completa.

L’header diagnostico `X-Astra-Calendar-Cache` distingue `hit`, `generated`, `reuse`,
`partial`, `legacy`, `warning` ed `empty`, senza riportare token o identità.
`legacy` indica che il nuovo SQL non è installato: il vecchio percorso autorizzato
resta disponibile, ma il riuso persistente non è ancora attivo.
Il rapporto completo delle risorse, le procedure di verifica e i limiti della
validazione sono in [Audit Vercel 11 novembre 2026](vercel-audit-2026-11-11.md).
