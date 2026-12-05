# Second Gear

Korábbi munkacím: Rust to Riches.

Autókereskedő-szimulátor böngészőben: valós budapesti 2D térkép, a helyszínek 3D-ben. Fejlesztő: **Trendon Gaming**.

## Futtatás
Statikus oldal, nincs build lépés. A JavaScript modulok miatt **webszerverről** kell megnyitni (fájlként dupla kattintással nem indul):

```
cd second-gear
python3 -m http.server 8000
# majd: http://localhost:8000
```

Netlify: Base directory és Publish directory = `second-gear`, Build command üres.

## Felépítés
- `index.html`: töltőképernyő, főmenü, nehézségválasztó, játék
- `css/game.css`: minden stílus
- `js/main.js`: menük, felső sáv, oldalpanel, párbeszédablakok, játékciklus
- `js/sim/`: a szimuláció (nincs benne DOM)
  - `game.js`: állapot, idő, mentés, minden játékos-művelet (utazás, vásárlás, alku, szerviz, eladás, ingatlanok, havi költségek)
  - `cars.js`: autók generálása, állapot, rejtett hibák, értékbecslés és értékvesztés
  - `world.js`: a valós Budapest kerületei, útvonaltervezés a valódi úthálózaton (A*), hidak, utcanevek, utazási idő
  - `service.js`: saját szerviz: felszerelés (emelők, diagnosztika, gumizó, fényezőkabin), szerelők felvétele szakma szerint, javítás órára, külső megrendelések bevétele
  - `franchise.js`: márkakereskedés: szerződés az importőrrel, belépési és havi partnerdíj, kedvezményes új autók, jutalék az eladások után, éves célszám
  - `biz.js`: vállalkozás: iroda, kereskedési engedély, e-mail, toborzás, alkalmazottak munkája, bank és hitelek (a `game.js` hookjain keresztül kapcsolódik)
- `js/data/catalog.js`: 30 kitalált márka és 140 modell (valós autókra emlékeztetnek, de nem másolatok; a lista a `tools/marka-valaszto.html` pipálós oldalon készült), hibák listája
- `js/view/view.js`: a nézet: utazás közben a 2D térkép, megérkezéskor a helyszín 3D-ben (napszak, éjszakai világítás)
- `js/view/map2d.js`: felülnézeti térkép OpenStreetMap-adatokból: utak osztály szerint, hidak, villamos- és vasútvonalak, víz, parkok, erdők, területhasználat, 365 ezer épület, kerülethatárok, utca- és városrésznevek; csempékre bontva, nagyításkor töltődik
- `js/view/local3d.js`: a helyszínek valós léptékben, PBR-anyagokkal, emberek nélkül: bérház az utcán (lakás az emeleten, lent az autóink mások autói között), garázssor, telephely irodakonténerrel vagy (emeletes) irodaépülettel és saját műhellyel, nyolcféle autószalon, magánszemély eladó (kertes ház vagy belvárosi bérház), kereskedő eladó (bemutatóterem, eladó autók sorai), szerviz
- `js/view/cars3d.js`: az autók modellje: minden típus a megfelelő valós autó méreteiből (hossz, szélesség, magasság, tengelytáv, kerékméret) épül sima, kihúzott karosszériaként; márkajellegű hűtőrács és lámpák, évjárat szerinti formavilág, részletes felnik, féktárcsa, rendszám; állapot szerint rozsda, horpadás, fakult fény, karcok, kopott gumi. Itt van a „fotóstúdió” is, amely az autók képét rendereli a panelhez
- `js/view/town3d.js`: a helyszínek beépített környezete: belvárosi utcák háromféle képpel (régi bérházsor; bérházak és modern társasházak vegyesen; különálló villák és kisebb házak kertekkel), lakótelepi panelházak a garázssorok körül, ötféle családi ház (Kádár-kocka, régi parasztház, modern lapostetős, modern nyeregtetős, villa dupla garázzsal) különféle kerítésekkel, és a telephelyek, szalonok, szervizek körüli üzleti telkek (raktárcsarnok, irodaház, áruház, benzinkút, konténeres telep), mögöttük nagy csarnokok
- `js/view/assets.js`: a Poly Haven-anyagok (textúrák, modellek, HDRI égbolt) betöltése
- `assets/map/`: a térképadatok (`tools/map/build_map.py` készíti egy OSM-kivonatból); `assets/map/hu/`: egész Magyarország (`tools/map/build_country.py`)
- `assets/ph/`: textúrák, kellékek és égbolt a Poly Havenről (CC0)
- `vendor/three/`: Three.js 0.170 (MIT licenc)
- `assets/brand/`: logók

## Játékszabályok röviden
- Idő: alapsebességen (1×) 1 valós perc = 10 játékperc; 2×, 5×, 10× gyorsítás, szóköz = szünet.
- Nehézség: nehéz 2 000 € + 25 éves autó, utcai parkolás; közepes 6 000 € + 10–15 éves autó + bérelt garázs (2 hely, 300 €/hó); könnyű 20 000 € + 3 éves autó + bérelt kis telephely (8 hely, irodakonténer, 2 000 €/hó) egy 10 éves autóval.
- Havi költség minden hónap 1-jén: bérleti díjak, 600 € megélhetés, 18 €/autó biztosítás és adó. Két egymást követő hónap mínusz = csőd.
- A piacon személyautók és pickupok vannak (Toyoda Hilo, Fordan Rangero, Nissano Navaro, Volkner Amaro). Furgonok és autómentők később külön kereskedésekben lesznek, a piacon nem.
- Hibridek: a tisztán hibrid típusok (Priuso, C-HQ, Camro, Nirro, Lexor) mellett sok újabb típusból évjárattól függő arányban van hibrid és plug-in hibrid változat is (pl. Yarin 2012-től, Corollo 2019-től szinte mind hibrid, prémium márkáknál plug-in). Automata váltósak, valamivel értékesebbek, és idősebb korban gyengülhet a hibrid akkumulátor. Hátul „hybrid” felirat jelzi őket.
- Piac – részletes kereső: márka és típus, karosszéria, kategória (köztük hibrid), üzemanyag, váltó; évjárat, ár, kilométer és (eladó szerinti) állapot tól–ig; távolság (km, légvonalban), hirdetés kora, eladó típusa, csak sürgős, csak meg nem nézett. Rendezés feladás, ár, évjárat, km, állapot, távolság, név vagy ár/piaci érték szerint, növekvő vagy csökkenő sorrendben.
- Autót csak a helyszínen lehet venni (8:00–20:00). Ott körbe lehet nézni, szervizben át lehet vizsgáltatni, alkudni lehet (3 ajánlat).
- A rejtett hibák később kiderülhetnek (útközben, állás közben, szervizben, vagy a vevő szerelője találja meg). A kilométeróra is lehet visszatekerve.
- Eladás: hirdetés (15 €), a vevők ajánlatot tesznek, ellenajánlat adható; vagy azonnal felvásárlónak a piaci ár kb. 68%-áért.
- Ingatlanok bérelhetők (2 havi kaució) és megvásárolhatók (+4% illeték és díj).

A logó betűtípusa Anton (SIL Open Font License), görbékké alakítva.

Térképadatok: © OpenStreetMap-közreműködők, ODbL licenc (openstreetmap.org/copyright). A kivonat forrása a BBBike (download.bbbike.org). Textúrák, 3D kellékek és HDRI égbolt: Poly Haven, CC0.

### v0.3: vállalkozás
- **Üzenetek** (régebben Számítógép): az idő olvasás közben is telik a beállított sebességgel, csak a menü állítja meg. Minden hivatalos ügy e-mailben érkezik (hatóság, bank, jelentkezők, alkalmazottak jelentései, havi elszámolás).
- **Iroda:** telephelyen alakítható ki (irodakonténer 2 munkahellyel, 3 500 €, 7 nap); a IV. és XVII. kerületi telephelyen már van iroda.
- **Kereskedés:** irodás telephelyen engedélyt lehet kérni (3 000 €, 14–21 nap). Utána ott az autók hirdetési díj nélkül árulhatók, és több, kicsit jobban fizető vevő jön.
- **Toborzás:** álláshirdetés (80 €, 14 nap), az önéletrajzok e-mailben jönnek: kor, végzettség, tapasztalat, hasonló munkakörben töltött évek, pályakezdő vagy sem. A fizetési igény ezektől függ; kevesebbet is lehet ajánlani, de akkor visszautasíthatja.
- **Alkalmazott (autóbeszerző és értékesítő):** a megadott feltételek (max. ár, kor, kategória) alapján naponta jó áron megvehető autókat ajánl e-mailben; kérésre elmegy, megnézi, lealkudja, és jelent. Megvenni csak a játékos jóváhagyásával veszi. Értékesítőként tárgyal a vevőkkel, és a játékos által megadott minimum ár fölött el is adhat. A haszonból jutalék adható. A tényleges ügyessége egy hónap után látszik. Bér + 13% járulék havonta; elégedetlen munkatárs fizetésemelést kér vagy felmond.
- **Bank:** hitelkeret az autók értéke, a saját ingatlanok, az eladások és a kereskedés alapján; 12/24/36/60 hónap, annuitásos törlesztés minden hónap 1-jén, előtörlesztés 1% díjjal.

### v0.4: helyszínek és autóképek
- Alapból a helyszínt látod, ahol vagy: telephely, garázs (benne vagy), vagy az albérleti szoba. Mindegyikben van számítógép; rákattintva megnyílik.
- A saját autóid a helyükön állnak (telephelyen a beállókban, garázsban, albérletnél az utcán). Rájuk kattintva megnyílik az adatlapjuk.
- A nagy térkép akkor jön elő, amikor elindulsz valahova; a „Térkép” gombbal bármikor megnézheted.
- Az eladónál a ház előtt áll az autó, mellette az eladó.
- Minden hirdetésnek és autónak van képe, amely a típusához és az állapotához igazodik.


### v0.5: valós Budapest, élethű helyszínek és autók
- A térkép felülnézeti 2D, a valódi Budapest OpenStreetMap-adataiból: minden utca, híd, park, víz és épület a helyén. Húzással mozgatható, görgővel vagy két ujjal nagyítható; ráközelítve látszanak az épületek és az utcanevek.
- Az utazás a valódi úthálózaton történik, a térképen kék vonal mutatja; a Dunán a valódi hidakon kelsz át.
- A hirdetések valós utcákon vannak (az utcanév a helyszínnél is látszik). A régi mentések betöltéskor átkerülnek az új térképre.
- A helyszínek 3D-ben, valós léptékben, emberek nélkül: a lakás egy belvárosi bérház emeletén van, lent az utcán áll az autód a többiek között; garázssor redőnyökkel; a kezdő telephelyen irodakonténer, később irodaépület; magánszemély eladó kertes házzal vagy bérházzal; kereskedő eladó bemutatóteremmel; szerviz. Éjszaka kigyúlnak a lámpák.
- Az autók a valós megfelelőjük méreteivel készülnek, márkajellegű orral, évjárat szerinti formával és részletes kerekekkel.

Térképadatok újragenerálása: `python3 tools/map/build_map.py Budapest.osm.pbf assets/map` (kell hozzá: `pip install osmium shapely`).

### v0.6: saját szerviz, márkakereskedés, egész Magyarország
- Saját szerviz a műhelyekben és szalonokban: felszerelés vásárlása (alap emelőállás 7 500 €/állás, diagnosztika 4 800 € + 60 €/hó, gumizó 3 600 €, fényezőkabin 34 000 €), szervizengedély (1 200 € + 90 €/hó), szerelők felvétele hirdetéssel (segéd 1 000, autószerelő 1 450, villamossági 1 750, lakatos 1 500, fényező 1 600, műhelyvezető 2 300 € bruttó/hó + 13% járulék). Javításkor választható a külső szerviz vagy a saját; a saját csak alkatrészt és munkaidőt kér. A szabad szerelők külső megrendeléseken keresnek.
- Új ingatlanok: két műhely (XV., XXI.) és két autószalon (XIII. Váci út, XI. Budaörsi út), saját 3D-s jelenettel (üvegfalas bemutatóterem, szervizcsarnok).
- Márkakereskedés a PC „Márkák” alkalmazásában: az importőrnek pályázni kell (saját tőke, szalon, eladók és szerelők száma), 3–5 hét elbírálás, utána belépési díj, berendezés és havi partnerdíj. Cserébe az új autókat listaár alatt rendelheted (8,5–11%), de minden eladás után jutalék jár az importőrnek (2–3%), és az éves célszám 60%-a alatt felbontják a szerződést.
- Egész Magyarország térképe: országhatár, megyék, minden település, folyók, tavak, erdők, vasút és az országos úthálózat; ráközelítve a városok utcái és épületei is. Az eladók egy része vidéken hirdet (a vidéki autó kicsit olcsóbb), az utazás az országos úthálózaton számol autóval, vonattal/busszal vagy taxival.

Országos adatok újragenerálása: `python3 tools/map/build_country.py hungary.osm.pbf assets/map/hu` (az OSM-kivonat forrása: BBBike / Geofabrik, © OpenStreetMap-közreműködők, ODbL).
- A márka- és modellválaszték bővült: 30 márka, 140 modell (köztük egyterűek, furgon, pickup, kupék, hibridek és elektromos autók), valós méretekkel és 2026-os listaárakkal.
- Generációk: a `js/data/gens.js` minden modellhez megadja a valós generációkat és faceliftezett változatokat (gyakori modelleknél kb. 30 évre visszamenőleg, ritkábbaknál legfeljebb ~5-öt), gyártási évekkel és valós méretekkel (hossz, szélesség, magasság, tengelytáv). A 3D modell az autó évjáratához tartozó generáció méreteiből és formai jellemzőiből (csomagtérajtó dőlése, szélvédő dőlése, motorháztető, övvonal) épül, az adatlapon pedig megjelenik a generáció jele (pl. „Golf VII FL”).
- Forrás: angol Wikipédia (az infoboxok adatai) és Wikimedia Commons (referenciafotók). A gyűjtő szkriptek a `tools/cars/` mappában vannak: `crawl_wiki.py articles.json gens.json` a generációkat, `fetch_imgs.py gens.json mappa modell…` a referenciafotókat tölti le. A fotók nem részei a játéknak, csak a modellezéshez kellenek; a letöltött képek forrásoldalait a mappa `credits.txt` fájlja sorolja fel.
- Újabb autók formája és lámpái: a 2000 utáni autóknál magas, egyenes motorháztető és tompa, függőleges orr; oldalt vállvonal. A 2011 utáni autók modern lámpákat kapnak: keskeny, hátrahúzott, sötét házú fényszóró projektorokkal és LED-es nappali fénnyel, osztott, füstös piros hátsó lámpa LED-csíkokkal, és modern lökhárító (széles alsó hűtőrács, fekete sarokbetétek LED-es ködlámpával). A legújabb generációk (pl. Golf VIII) vékony LED-fényszórót és a hűtőrácson átfutó fénycsíkot kapnak (`lamp`, `bar` a gens.js-ben).
- Márkánkénti formatervezés: a `js/view/design.js` márkánként és generációnként adja meg a fényszórók, hátsó lámpák és a hűtőrács formáját; a márkákat egyenként, valós fotókkal összevetve vesszük sorra (elsőként a Volkner). A ferdehátúak hátul a valódi autókhoz hasonlóan záródnak: lejtő tető, dőlt csomagtérajtó, vastag C-oszlop és hátrafelé keskenyedő utastér széles „vállakkal” (`tail`, `cp`, `cps` a gens.js-ben). A `round` (0–1) adja meg, mennyire lekerekített a karosszéria: felülnézetben ívesebb sarkok, alul behúzódó oldalak, boltozatosabb tető (a Golf V–VIII a legkerekebb). A Skodia (második márka) korszakonként saját lámpa- és rácsnyelvet kap: régi szögletes lámpák, krómkeretes, felül csúcsos rács függőleges lécekkel, később kristályos „C” hátsó lámpák, 2019-től SKODIA felirat a csomagtérajtón, 2024-től sötét, keskeny „Modern Solid” orr. A kombik és SUV-ok teteje egyetlen tiszta ívben fut hátra, a hátsó ablak szélétől széléig ér. Mind a 30 márka megkapta a saját jellegzetességeit a `design.js`-ben: lámpakörvonalak ívekkel (`cv`, éles sarok `[u, v, 1]`), nappali fények és LED-csíkok, kettéosztott lámpák (`o2`), fénygyűrűk (`rings`), hátsó fénycsík (`bar`), adatból rajzolt hűtőrácsok (`GRILLE`: körvonal, lécek, méhsejt, krómcsíkok, alsó rács, eltolt rendszám) és márkajelvények (`BADGE`). Néhány példa: Opal-szárny és Vizor, Peugo-agyarak és három karom, Citroan-chevronszárnyak, Bavarra-vesék angyalszemekkel, Mercedor négy szeme, Volvar Thor-kalapácsa, Alfa-pajzs eltolt rendszámmal, Jeepo hét rése, Lexor-orsó, Porscha négy LED-pontja.
- 3 és 5 ajtós változatok: ahol egy generáció mindkettővel készült (`d3`: a 3 ajtósok aránya), minden autó az azonosítója alapján kap egyet. Az adatlapon a „Karosszéria” sor mutatja (pl. „3 ajtós ferdehátú”), a 3D modellen pedig a 3 ajtós autónak egy hosszú ajtaja és hátrébb lévő B-oszlopa van.
- Autófotók: a fotóstúdió 45°-os elölnézetből fényképez (mint egy hirdetésfotó), az oldalsó ablakok már nem tükröződnek fehérre.

### v1.0: teherautók, vizsga, kozmetika, aukció, átírás
- Három új haszonjármű a haszonjármű-telepeken (venni vagy bérelni): platós autószállító teherautó (58 000 €, 180 €/nap, 350 €/hó): egyszerre 3 autót visz a helyeid között, és a megvett autót is elhozhatod vele; mobil szerelőautó (24 000 €, 90 €/nap, 160 €/hó): az eladónál ingyen és gyorsabban diagnosztizálhatsz, a saját helyeiden 10%-kal gyorsabban szerelsz (az utcán ezzel sem lehet javítani); emelőhátfalas teherautó (38 000 €, 140 €/nap, 250 €/hó): nagy alkatrészt hozhatsz vele, a bontott alkatrészeid átlag 7 nap alatt kelnek el 12 helyett, és a bontó 15%-kal többet ad a maradékért.
- Autók átszállítása (Ingatlanok → a hely lapja): kijelölt autók saját járművel (autószállító 3, autómentő vagy utánfutó 1 autó; csak üzemanyag, de te vezetsz) vagy autónként rendelt trélerrel.
- Műszaki vizsga (`js/sim/extras.js`): minden autónak van lejárati dátuma, a piacon kb. minden nyolcadiknak (nagy hibásoknál felének) lejárt. A lejárt vizsga kb. 6%-kal csökkenti, a legalább 18 hónapig érvényes kb. 3%-kal növeli az árat. Vizsgaállomás Budapesten 3, vidéken városonként 1. A vizsgadíj mindenhol kb. ugyanannyi (110–130 €, állomásonként pár euró eltérés), a távolság csak a szállítás díját növeli; a lista az autóhoz legközelebbi állomásokkal kezdődik, a vizsgán kiderülnek a rejtett fék-, futómű-, gumi-, rozsda- és alvázhibák, és ezek miatt meg is bukik az autó. Ha átmegy, 2 évig érvényes.
- Autókozmetika Budapesten 3, vidéken városonként 1: kb. 200–320 €, egy nap; a karosszérián és a belső téren többet javít, mint a saját takarítás, és a kopott kárpitot is rendbe hozza. Autónként egyszer.
- Autóaukció Budapesten (XVIII.) és Győrben: minden szerdán 10:00-kor 8–12 tétel (flotta- és lízingautók, beszámított autók, totálkárosak). Online, előre lehet licitálni egy maximummal és célhellyel; a győztes egy lépcsővel (50 €) a második legjobb ajánlat fölött kapja meg. 6% jutalék és tréler. Az állapotlap csak a jól látható hibákat mutatja.
- Átírás: a megvett autót 15 napon belül a cég nevére kell íratni, addig nem hirdethető meg. Online intézhető (az érték kb. 3%-a, 60–900 €, plusz 30 €), magad (fél óra) vagy egy alkalmazottad intézi munkaidőben; beállítható, hogy minden új autóét automatikusan ő intézze. Késedelemért 150 € bírság. Kereskedési engedéllyel nem kell átírni (kereskedői készlet). A régi mentések autói átírtnak számítanak.
- Leterheltség (Csapat fül): minden irodai feladat elviszi a munkatárs idejének egy részét: autókeresés 30%, értékesítés 8% + 5% meghirdetett autónként, autómegtekintés 18%, átírás 10%, adminisztráció 1,5% autónként és 5% helyenként. A közös munka (adminisztráció, egy hely értékesítése) megoszlik a munkatársak között, ezért egy második ember sokat levesz az elsőről. 100% fölött túlterhelt: lassabban és pontatlanabbul dolgozik (rosszabb becslés, kihagyott keresés, kevesebb vevő, elrontott átírási adatlap), és naponta nő a stressze. Tartós stressztől romlik a hangulata, szól, hogy sok a munka, végül felmondhat. 100% alatt a stressz napról napra csökken. Amíg csak egy alkalmazott van, a feladatok egy részét érdemes magadnak megtartani. Az átírás bízható „mindig a legkevésbé leterhelt munkatársra”.
- Eladói értékelések: a kereskedések állandó cégek (36 db) sok értékeléssel (1–5 csillag). A jó hírűek becsületesebbek, a hibák egy részét előre elmondják, és ugyanarra az autóra többet kérnek (kb. +6% csillagonként); a rossz hírűek olcsóbbak, de többet titkolnak. A magánszemélyek kb. harmada adott már el autót, nekik néhány értékelésük van. A piaci keresőben szűrni lehet az értékelésre.
- Lopott autók: nagyon ritkán (a magánszemélyek hirdetéseinek kb. 0,5–1%-a), főleg régebbi és sérült autók, rendszerint értékelés nélküli, kevésbé becsületes eladóktól, kicsit gyanúsan olcsón. Kereskedőnél és aukción nincs ilyen. Az eredetiségvizsgálaton derül ki (vizsgaállomáson, 80 €), ami az átírás feltétele (60 napig érvényes). Vétel előtt is kérhető az eladónál (2 óra): a tolvaj kb. 75%-ban kitér előle (a becsületes magánszemély is 8%-ban), ha mégis elmennek, lebukik, és a játékos csak a díjat és az idejét veszíti. Vétel után kiderülve a rendőrség lefoglalja az autót, a játékosnak nincs vele több dolga, de minden, amit rá költött, a vételár is, elveszett. A műszaki vizsgán is kiderül. Az átírást intéző alkalmazott magától lefoglalja az eredetiségvizsgálatot.

### v0.9: használható helyek
- Új „Helyek” fül és térképjelek (`js/data/venues.js`): szervizek, gumisok, alkatrészboltok, bontók és haszonjármű-telepek. Nem megvásárolhatók, de oda lehet menni, és mindegyiknek saját nyitvatartása van (vasárnap minden zárva, szombaton több hely zárva vagy rövidebben van nyitva).
- Szervizek: Budapesten 6, vidéken városonként 1–2. Kisebb műhely: 80%-os ár, lassabb, 4 nap várakozás (néha 8), nem vállal motor- és váltócserét, nagy törést, légzsákot, és 12% eséllyel nem sikerül rendesen a javítás. Közepes: átlagár, 3 nap (néha 7), 4% hibázás. Nagy, profi: 135%-os ár, másnapra fogad, gyorsabban dolgozik, mindent megcsinál, nem hibázik, és nagyobb eséllyel talál rejtett hibát. A szervizt a „Szervizbe viszem” ablakban lehet választani; a messzebbiek drágábban szállítják az autót.
- Gumisok: Budapesten 4, vidéken városonként 1–2. Csak gumis munkát vállalnak, olcsóbban és gyorsan, gyakran még aznap.
- Alkatrészboltok: Budapesten 3, vidéken városonként 1. A saját kezű javításhoz mostantól előbb alkatrész kell: a boltban személyesen, vagy házhoz rendelve (szállítási díj, másnapra ér oda, ahol az autó áll). A boltok árai kicsit eltérnek.
- Bontók: Budapesten 3. Bontott alkatrészt adnak az új ár 55%-áért (elektronikát nem), de azzal kicsit nagyobb eséllyel nem sikerül a szerelés. A roncsokért mindegyik másképp fizet, a távolabbiak levonják a szállítást.
- Haszonjármű-telepek: Pesten 2, vásárlás vagy bérlés 1, 3 vagy 7 napra. Furgon: nagy alkatrészeket (motor, váltó, karosszériaelemek) csak ezzel lehet magadnak elhozni. Autómentő: megvett autót, nem menetképeset is, magad viheted el (csak üzemanyag), ha nem a saját autóddal mentél. Utánfutó: a saját autóddal húzva viheted el a megvett autót. Saját járműnél havi fenntartási díj jár.

### v0.8: létesítmények
- Telephelyek (üresek, a játék elejétől elérhetők): kis (X., 8 autó, irodakonténer 1 munkahellyel), közepes (IV., 16 autó, irodakonténer 2 munkahellyel, kisebb irodaépületre bővíthető: 3 munkahely, 25 000 €, 30 nap), nagy (XVII., 24 autó, kisebb irodaépület 5 munkahellyel, emeletráépítéssel 8 munkahely, 30 000 €, 30 nap).
- Műhely csak telephely mellé építhető, külön nem bérelhető és nem vehető (`YARD_WS` a `js/sim/service.js`-ben): kis műhely a közepes és a nagy telephely mellé (4 állás, emelőkkel és gumiszerelő géppel, 40 000 €, 21 nap, fenntartás 650 €/hó), szervizcsarnok csak a nagy mellé (8 állás, diagnosztikával is, 100 000 €, 45 nap, fenntartás 1 600 €/hó). A kis műhely 70 000 €-ért csarnokká bővíthető. A régi önálló műhelyek (XV., XXI.) lekerültek a piacról.
- Autószalonok: Budapesten 3 kisebb és 5 nagy, vidéken 4 kisebb (Eger, Kecskemét, Székesfehérvár, Nyíregyháza) és 5 nagy (Debrecen, Győr, Szeged, Miskolc, Pécs). Kisebb: 40 autó, bemutatóterem 6 autónak, 4 állásos műhely, iroda 6 hellyel; nagy: 60 autó, bemutatóterem 12 autónak, 8 állásos szervizcsarnok, iroda 8 hellyel. Mind kész épület, saját kinézettel (homlokzat, tetőforma, torony, emelet, pilon). A budapesti árak 20%-kal lejjebb mentek, a vidékiek olcsóbbak. Vidéken a vármegyei kormányhivatal intézi az engedélyeket.
- A szalonokban más cégek működnek, a térképen nem látszanak. A játék elején egy kisebb és egy nagy szalon kiadó vagy eladó, később átlag 1–3 havonta szabadul fel egy (egyszerre legfeljebb három). Egy ajánlat átlag 30 napig (20–40 nap) él, utána más viszi el. Erről az első alkalmazott, alkalmazott nélkül az ingatlanfigyelő szolgáltatás küld üzenetet, és addig a térképen is megjelenik (narancs jel). Az Ingatlanok fülön mind látszik, a foglaltak is.
- Régi mentés: a kis telephely irodát kap, a már megépült irodák megmaradnak.

### v0.7: törött és hibás autók
- Külső szerviz időpontra: az első szabad időpont általában 3 nap múlva van, zsúfolt heteken (minden nap 20% eséllyel) 7 nap múlva. Az időpontot a szervizablakban és az autó lapján is látni. A szerviz akkor viszi el az autót, és akkor kell fizetni. Ha addig meghirdeted, eladod vagy a saját műhelyedbe viszed, az időpont elmarad; le is mondható.
- A piacon a hirdetések kb. hatoda sérült vagy nagy hibás autó: törött (kisebb vagy nagyobb törés elöl, hátul vagy oldalt), totálkáros, motorhibás vagy váltóhibás. A hirdetés első mondata megmondja, mi a baja, a listán címke jelzi, a részletes keresőben pedig szűrni lehet rá (csak ép / csak sérült / törött / totálkáros / motor- vagy váltóhibás).
- Törésmodell (`js/data/catalog.js` FAULTS, `special`): zónánként három fokozat (lökhárító és karcok → törött eleje/hátulja/ajtók → roncsolódott eleje, hátulja vagy oldala). Súlyos töréshez gyakran járul kioldott légzsák, baleseti futóműsérülés és rejtett alvázsérülés (ez utóbbi csak átvizsgálással derül ki). Totálkáros az autó, ha a javítás többe kerülne az ép értékének 70%-ánál: javítás után is kb. 15%-kal kevesebbet ér, mint ép társai.
- A rossz motor (motorcsere) és a rossz váltó (váltócsere, automatánál drágább) a súlyos törésekhez hasonlóan nem menetképessé teszi az autót: csak trélerrel lehet elvinni, és nem lehet vele járni.
- Árazás: a nagy javítások költségét a vevők ráhagyással vonják le, a régebbi autókat bontott és utángyártott alkatrészekkel javítják (olcsóbb). Külső szervizzel a sérült autón kicsi a haszon, a totálkároson többnyire ráfizetés; saját műhellyel (csak alkatrész) jelentős a haszon.
- Saját kezű javítás csak saját garázsban, telephelyen, műhelyben vagy szalonban: az utcán nem lehet szerelni, onnan szervizbe kell vinni az autót. A játékos csak az alkatrészt fizeti (a szervizár fele), cserébe órákig dolgozik. Ha van a helyen emelő (műhely alapfelszereléssel), 20%-kal gyorsabb.
- Szerelési tapasztalat (`DIY_LEVELS` a `js/sim/game.js`-ben): a saját munkaórák gyűlnek, négy szint van (kezdő, haladó 50 óránál, gyakorlott 200-nál, mester 500-nál). Magasabb szinten gyorsabb a munka, kisebb a rontás esélye, és nehezebb munkák is elérhetők: kezdőként fék, kárpit, klíma, olajcsere; haladóként injektor, lengéscsillapító, fékcső, ajtó, szilentek, vezérlés, lökhárító; gyakorlottként kuplung, turbó, kettőstömegű lendkerék, váltócsere, törött eleje vagy hátulja; mesterként hengerfej, motorcsere, légzsák.
- Szerelési hiba: a munka néha nem sikerül (a munka nehézségén és a tapasztalaton múlik, 1–32%). Ilyenkor a hiba megmarad, az alkatrész fele még használható (a következő próbálkozásnál beszámít), és a játékos dönthet úgy, hogy inkább szervizbe viszi. Az esély a gombon látszik.
- Bontás: a roncs eladható bontónak (elszállítja, az alkatrészek értékének kb. felét és a vasárat fizeti), vagy a játékos maga szedi szét a garázsában (10–20 óra). Ilyenkor az ép alkatrészek egyenként kelnek el (átlag 12 nap alatt), a kaszniért a vasátvevő fizet. A még el nem kelt alkatrészeket bármikor elviheti a bontó. Az alkatrészek értéke az alkatrészek állapotán múlik, régi autóknál a kereslet miatt relatíve több. Totálkáros autónál a saját bontás jellemzően többet hoz, mint a felvásárló.
- 3D-ben is látszik: összegyűrt eleje vagy hátulja (eltolt ütközésnél az egyik sarok jobban), felgyűrődött motorháztető, behorpadt oldal, összetört, nem világító lámpák szilánkokkal, lekarcolt festék, és súlyos ütközésnél ferdén álló első kerék.

### Nézet és kezelés (v1.0.1)
- „Térkép | 3D” kapcsoló a jobb alsó sarokban (M billentyű). Úton a 3D a megérkezéskor nyílik.
- „Megtekintés 3D-ben”: bármely ingatlan, szolgáltató vagy eladó helye megnézhető odautazás nélkül. A nem saját épületen a jelenlegi bérlő neve, vagy „Kiadó”/„Eladó” áll.
- Vezérlőgombok mindkét nézetben: nagyítás, kicsinyítés, mozgatás, hol vagyok / alapnézet, 3D-ben forgatás. Billentyűk: + −, nyilak/WASD, Q/E, H.
- 3D-ben a panel félrehúzódik (telefonon a fülsorig, asztalin jobbra, a ‹ füllel visszahozható); fülre vagy elemre kattintva visszajön. A 3D kamera nem távolodhat el a helyszíntől.
- A megtekintett autó (a panelen nyitott hirdetés vagy autó, illetve az eladó autója, akinél vagy): 3D-ben narancs jelölő lebeg fölötte, és gyűrű van körülötte. A „⌖ Megtekintett autó” gomb (F) odaviszi a kamerát, a térképen pedig a jelöléséhez ugrik. A térképen a megtekintett hely jelölése mindig felül van, lüktető kerettel, és a saját jelölésed félrehúzódik mellőle. A jelzősáv üres része már nem takarja el a térképet a kattintás elől.

### Piac, kereskedések, foglaló (v1.1)
- A 3D-ben csak egy narancs ellipszis jelöli a megtekintett hirdetett autót (saját autót nem jelöl). A 3D-ben bármelyik hirdetett vagy saját autóra kattintva megnyílik az adatlapja.
- 22 kereskedés, mindegyik saját, fix címmel; egy kereskedésnél legfeljebb 12 autó áll. A piacon mind külön hirdetés, ugyanarra a címre. A telepen minden autójuk ott áll a 3D-ben, kattintásra megnyílik, körbenézhető, átvizsgálható, alkudható és megvehető.
- A piac kb. 150 autóval indul. Napi ~17 új hirdetés jön, a régiek lejárnak vagy elkelnek, így tartósan 130–150 autó van fent. A kereskedők autói tovább maradnak. A „Kapós” autók (főleg a piaci ár alattiak) háromszor gyorsabban kelnek el.
- Foglaló autóra: az ár 10%-a (legalább 100 €), 3 napra. Telefonon, látatlanban is lehet. Rögzíti az árat, és beszámítják; ha nem veszed meg, elvész.
- Szalonok: hogy meddig maradnak a piacon, nem kiszámítható. Mindegyik saját napi elkelési esélyt kap: 1/150-től 1/2,5-ig, logaritmikusan egyenletes eloszlásban. Bérelni vagy venni csak foglaló után lehet (bérlésnél 1 havi díj, vételnél 10%). Ezután 14, illetve 30 nap van a szerződés aláírására; a foglalót beszámítják, különben elvész.
- Utcai lámpák: minden utcaképen sűrűbben állnak. Sötétedéskor a lámpatest izzik, köré fényudvar rajzolódik, és lefelé világító spotfény meleg fénykört vet a járdára és az úttestre. Éjszaka a jelenetet a lámpák világítják meg; a szórt égbolt- és környezeti fény csak halvány.
- A kamera nem mehet be az épületekbe. A nézett ponttól a kameráig sugarat vetünk; ha fal, tető vagy kirakatüveg van útban, a kamera előtte megáll. Ha a nézet elfordul a faltól, a kamera visszaáll a választott távolságra.
- A belvárosi (bérházas) utcán a lámpások helyett 8,5 m magas, kinyúló karú utcai lámpák állnak, váltakozva a két oldalon, 24 méterenként. Fényük kb. 100°-os kúpban esik le: alattuk világos sáv van az úttesten és a járdán, közöttük félhomály. A kertvárosban és a kereskedéseknél maradtak a kis lámpások.
- Az ablakok fénye: a lakások este egyenként sötétednek el 22:00 és 0:30 között. Utána legfeljebb 1–2 „bagoly” lakás világít hajnali 2-ig, és az esti fények kb. hetedében (minden 20. ablak körül) egész éjjel gyenge, meleg éjszakai fény ég. A korán kelők 5:30-tól újra felkapcsolják a villanyt.

### Rozsda (v1.1)
- 15 évnél idősebb autók rozsdásodhatnak (`car.rust`, 0–100%). Az érték kortól és karosszériaállapottól függ, nem csak kortól; a régi autók egy része felújított, rozsdamentes.
- Csak a jellemző helyeken jelenik meg apró foltként: kerékívek pereme, küszöb, ajtóillesztések alja, lökhárítók alsó sarkai.
- A tartott (telepen, műhelyben álló) öreg autókon a rozsda lassan nő, és új kopási hibák jelenhetnek meg.
- 6%-tól a rozsda javítható hiba: szervizben (a kis műhelyeknek nincs fényezőjük), saját műhelyben fényezőkabinnal, vagy saját kézzel Gyakorlott szinttől, legalább garázsban (utcán nem). A munkaidő a rozsda mértékével nő.
- 30%-tól a műszaki vizsgán megbukik.
- A kerékív-kivágás végei tiszta, függőleges vágások (korábban fekete ékek lógtak ki).

### Telephelyek mérete
A telephely pontosan akkora, amekkora az autóhelyeinek kell: a kis telep (8 autó) szűk, két sor négy autó, a közepes (16) két sor nyolc, a nagy (24) három sor nyolc. Felfestett állások és kerékvetők csak a nagy telepen vannak. A helyek száma nem bővíthető.

### Környezet és helyszínek (v1.2)
- A belvárosi utca a helytől függően régi bérházsor, bérházak és modern társasházak keveréke, vagy különálló villák és kisebb tömbök kertekkel. A parkoló autók a felfestett helyük közepén állnak.
- A kertvárosi eladó háza az eladott autóhoz illik: régi, olcsó autó Kádár-kocka vagy régi parasztház előtt, új, drága autó modern ház vagy villa előtt áll. A szomszédok hasonlók; a gazdagabb házaknál több, újabb és drágább autó áll.
- A szervizek típusonként másképp néznek ki: régi vakolt műhely nyeregtetővel (kis szerviz), acélcsarnok irodatoldalékkal (közepes szerviz, haszonjármű), modern szervizközpont üvegezett recepcióval (nagy szerviz, aukció), autókozmetika nyitott mosóállásokkal, vizsgaállomás átjárós sávokkal, gumis gumikazlakkal, alkatrészbolt kirakattal, bontó hullámlemez kerítéssel és egymásra rakott roncsokkal. Mindegyik utcán áll, más üzletek között.
- A telephelyet, a szalont és a szervizeket üzleti telkek veszik körül, a garázssorokat lakótelepi panelházak.
- Az autó, amellyel a játékos érkezik, külön áll: a telephelyen az iroda mellett, a garázs előtt, a szalonban a vezetőségi parkolóban, szerviznél a kapun belül. A szalonoknak külön vezetőségi és alkalmazotti parkolójuk van.
- Új Poly Haven-kellékek (CC0): pad, virágládák, szemeteszsák, biztonsági kamera, kerti bútor, szerszámkocsi, hegesztőkocsi, hordók, gázpalack, „csúszós padló” tábla, láda, kanna, kerti törpe, műanyag tartály és szék, utcai lámpa, csatornafedél.
