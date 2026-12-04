# Rust to Riches

Autókereskedő-szimulátor böngészőben, 3D-ben. Fejlesztő: **Trendon Gaming**.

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
  - `world.js`: stilizált Budapest (Duna, hidak, kerületek), útvonal és utazási idő
  - `biz.js`: vállalkozás: iroda, kereskedési engedély, e-mail, toborzás, alkalmazottak munkája, bank és hitelek (a `game.js` hookjain keresztül kapcsolódik)
- `js/data/catalog.js`: kitalált márkák és modellek (valós autókra emlékeztetnek, de nem másolatok), hibák listája
- `js/view/map3d.js`: a 3D nézet. Két módja van: a helyszín (ahol a játékos éppen van) és a városi térkép (utak forgalommal, belvárosi körfolyosós tömbök, lakótelepek, kertvárosi házak, Duna, hidak, Parlament, Budai Vár, Gellért-hegy, Bazilika, Margitsziget, Puskás Aréna, napszakok, éjszaka kivilágított ablakok)
- `js/view/local3d.js`: helyszínek belső terekkel, mindegyikben számítógéppel: albérleti szoba utcai parkolással, garázs, telephely (őrbódé, irodakonténer vagy irodaépület, kereskedői tábla), az eladó háza, a szerviz
- `js/view/cars3d.js`: az autók 3D modellje karosszériatípus, márka, kor és állapot szerint (rozsda, horpadás, fakult fény, karcok, kopott gumi, sárgult lámpa, acélfelni a régieken), és a „fotóstúdió”, amely az autók képét rendereli a panelhez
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

