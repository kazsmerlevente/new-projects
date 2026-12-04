# Rust to Riches

Autókereskedő-szimulátor böngészőben: valós budapesti 2D térkép, a helyszínek 3D-ben. Fejlesztő: **Trendon Gaming**.

## Futtatás
Statikus oldal, nincs build lépés. A JavaScript modulok miatt **webszerverről** kell megnyitni (fájlként dupla kattintással nem indul):

```
cd rust-to-riches
python3 -m http.server 8000
# majd: http://localhost:8000
```

Netlify: Base directory és Publish directory = `rust-to-riches`, Build command üres.

## Felépítés
- `index.html`: töltőképernyő, főmenü, nehézségválasztó, játék
- `css/game.css`: minden stílus
- `js/main.js`: menük, felső sáv, oldalpanel, párbeszédablakok, játékciklus
- `js/sim/`: a szimuláció (nincs benne DOM)
  - `game.js`: állapot, idő, mentés, minden játékos-művelet (utazás, vásárlás, alku, szerviz, eladás, ingatlanok, havi költségek)
  - `cars.js`: autók generálása, állapot, rejtett hibák, értékbecslés és értékvesztés
  - `world.js`: a valós Budapest kerületei, útvonaltervezés a valódi úthálózaton (A*), hidak, utcanevek, utazási idő
  - `biz.js`: vállalkozás: iroda, kereskedési engedély, e-mail, toborzás, alkalmazottak munkája, bank és hitelek (a `game.js` hookjain keresztül kapcsolódik)
- `js/data/catalog.js`: kitalált márkák és modellek (valós autókra emlékeztetnek, de nem másolatok), hibák listája
- `js/view/view.js`: a nézet: utazás közben a 2D térkép, megérkezéskor a helyszín 3D-ben (napszak, éjszakai világítás)
- `js/view/map2d.js`: felülnézeti térkép OpenStreetMap-adatokból: utak osztály szerint, hidak, villamos- és vasútvonalak, víz, parkok, erdők, területhasználat, 365 ezer épület, kerülethatárok, utca- és városrésznevek; csempékre bontva, nagyításkor töltődik
- `js/view/local3d.js`: a helyszínek valós léptékben, PBR-anyagokkal, emberek nélkül: bérház az utcán (lakás az emeleten, lent az autóink mások autói között), garázssor, telephely irodakonténerrel vagy irodaépülettel, magánszemély eladó (kertes ház vagy belvárosi bérház), kereskedő eladó (bemutatóterem, eladó autók sorai), szerviz
- `js/view/cars3d.js`: az autók modellje: minden típus a megfelelő valós autó méreteiből (hossz, szélesség, magasság, tengelytáv, kerékméret) épül sima, kihúzott karosszériaként; márkajellegű hűtőrács és lámpák, évjárat szerinti formavilág, részletes felnik, féktárcsa, rendszám; állapot szerint rozsda, horpadás, fakult fény, karcok, kopott gumi. Itt van a „fotóstúdió” is, amely az autók képét rendereli a panelhez
- `js/view/assets.js`: a Poly Haven-anyagok (textúrák, modellek, HDRI égbolt) betöltése
- `assets/map/`: a térképadatok (`tools/map/build_map.py` készíti egy OSM-kivonatból)
- `assets/ph/`: textúrák, kellékek és égbolt a Poly Havenről (CC0)
- `vendor/three/`: Three.js 0.170 (MIT licenc)
- `assets/brand/`: logók

## Játékszabályok röviden
- Idő: alapsebességen (1×) 1 valós perc = 10 játékperc; 2×, 5×, 10× gyorsítás, szóköz = szünet.
- Nehézség: nehéz 2 000 € + 25 éves autó, utcai parkolás; közepes 6 000 € + 10–15 éves autó + bérelt garázs (2 hely, 300 €/hó); könnyű 20 000 € + 3 éves autó + bérelt telephely (5 hely, 2 000 €/hó) egy 10 éves autóval.
- Havi költség minden hónap 1-jén: bérleti díjak, 600 € megélhetés, 18 €/autó biztosítás és adó. Két egymást követő hónap mínusz = csőd.
- Autót csak a helyszínen lehet venni (8:00–20:00). Ott körbe lehet nézni, szervizben át lehet vizsgáltatni, alkudni lehet (3 ajánlat).
- A rejtett hibák később kiderülhetnek (útközben, állás közben, szervizben, vagy a vevő szerelője találja meg). A kilométeróra is lehet visszatekerve.
- Eladás: hirdetés (15 €), a vevők ajánlatot tesznek, ellenajánlat adható; vagy azonnal felvásárlónak a piaci ár kb. 68%-áért.
- Ingatlanok bérelhetők (2 havi kaució) és megvásárolhatók (+4% illeték és díj).

A logó betűtípusa Anton (SIL Open Font License), görbékké alakítva.

Térképadatok: © OpenStreetMap-közreműködők, ODbL licenc (openstreetmap.org/copyright). A kivonat forrása a BBBike (download.bbbike.org). Textúrák, 3D kellékek és HDRI égbolt: Poly Haven, CC0.

### v0.3: vállalkozás
- **Számítógép:** minden hivatalos ügy e-mailben érkezik (hatóság, bank, jelentkezők, alkalmazottak jelentései, havi elszámolás).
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
