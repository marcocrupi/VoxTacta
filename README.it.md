<img align="right" src="docs/images/voxtacta.png" width="88" height="88" alt="">

# VoxTacta

<p>
  <a href="README.it.md" title="Italiano" aria-label="Italiano">🇮🇹</a> &nbsp;
  <a href="README.md" title="English" aria-label="English">🇺🇸</a> &nbsp;
  <a href="README.es.md" title="Español" aria-label="Español">🇪🇸</a> &nbsp;
  <a href="README.fr.md" title="Français" aria-label="Français">🇫🇷</a> &nbsp;
  <a href="README.de.md" title="Deutsch" aria-label="Deutsch">🇩🇪</a>
</p>

Quando parlare è difficile, puoi usare la voce del tablet. Tocca una carta
per dire «Ho sete» oppure scrivi un messaggio e fallo leggere ad alta voce.

VoxTacta è un’app gratuita e open source per la comunicazione aumentativa e
alternativa (CAA). Funziona offline, senza account, pubblicità o funzioni a pagamento.

<p>
  <img src="docs/images/it-grid.png" width="49%" alt="Le sei carte della griglia iniziale, tra cui Sì, No e Ho sete">
  <img src="docs/images/it-keyboard.png" width="49%" alt="Tastiera alfabetica con il messaggio CIAO pronto da leggere e la pronuncia delle lettere disattivata">
</p>

## Cosa puoi fare

- **Prepara le tue carte.** Salva lettere, parole o frasi che usi spesso.
  Se vuoi, aggiungi una foto per riconoscere la carta.
- **Organizza le griglie.** Scegli meno righe e colonne per avere carte
  più grandi. Le carte restano al loro posto anche se ruoti il tablet.
- **Scrivi con tasti grandi.** Scegli tra tastiera alfabetica e QWERTY. Puoi
  ascoltare ogni lettera mentre scrivi o far leggere solo il messaggio completo.
- **Scegli lingua e voce.** Seleziona italiano, inglese, spagnolo, francese
  o tedesco e ascolta le voci disponibili sul tablet per quella lingua.

## Come provare VoxTacta

**iPadOS 15.1 o successivo · Tablet con Android 7.0 o successivo**

VoxTacta è in fase di sviluppo. Non c’è ancora una versione pubblica.
Per parlare offline serve una voce installata sul tablet per la lingua
e la regione scelte.

La guida tecnica in inglese spiega come provare VoxTacta dal codice sorgente
su [tablet Android](docs/DEVELOPMENT.md#android-tablet) o nel
[simulatore iPad su Mac](docs/DEVELOPMENT.md).

## Il tuo primo messaggio

Apri **Le mie griglie** e scegli la griglia iniziale. In italiano si chiama
**Comunicazione quotidiana**. Tocca **Ho sete** per far pronunciare la frase
al tablet.

## Privacy e dati

VoxTacta salva sul tablet le griglie, le impostazioni e una copia delle foto
che scegli. Non invia statistiche e non sincronizza i dati nel cloud.
Il backup dell’iPad può includere questi dati. Su Android, disinstallare l’app
può eliminare le griglie e la copia di sicurezza locale.

I **Suggerimenti personalizzati** sono attivi all’inizio. Quando sono
attivi, la tastiera impara solo quando tocchi **Leggi**: conta parole,
coppie di parole e sequenze di tre parole, soltanto sul tablet. I
conteggi e questa impostazione restano esclusi dai backup. I conteggi non
sono un elenco dei tuoi messaggi, ma potrebbero bastare a ricostruire
parola per parola messaggi anche lunghi, o parti di essi. Disattivare
l’opzione nelle Impostazioni interrompe l’apprendimento e conserva i
conteggi. **Cancella parole apprese** li elimina in tutte le lingue.

In **Impostazioni → Backup e ripristino**, tocca **Crea backup** per salvare
un file `.voxtacta` sul tablet, su un’unità esterna o in un servizio proposto
dal selettore di sistema. **Il file non è cifrato e può contenere testi e foto
private.** Conservalo in un luogo sicuro. Con **Ripristina backup** puoi
confrontare i contenuti prima di sostituire tutte le griglie, le carte,
le immagini e le impostazioni su iPad o tablet Android.

## Guida all’uso

Nella [guida di VoxTacta](docs/USER_GUIDE.it.md) trovi le istruzioni per
[scrivere un messaggio](docs/USER_GUIDE.it.md#scrivi-un-messaggio),
[creare una griglia](docs/USER_GUIDE.it.md#crea-una-griglia) e
[scegliere la voce](docs/USER_GUIDE.it.md#scegli-la-lingua-e-la-voce).

## Aiuto e contributi

Puoi [segnalare un problema o proporre un miglioramento su GitHub](https://github.com/marcocrupi/VoxTacta/issues).
Se qualcosa non funziona, indica il modello del tablet, la versione del sistema operativo
e cosa è successo. Usa esempi inventati ed evita di condividere messaggi e foto personali.

Per contribuire al codice, consulta la [guida per sviluppatori](docs/DEVELOPMENT.md) in inglese.

## Autore e licenza

[@marcocrupi](https://github.com/marcocrupi) ha creato VoxTacta e ne cura lo sviluppo.

[Licenza Apache 2.0](LICENSE) · [Attribuzioni](NOTICE)
