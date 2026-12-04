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
- `js/data/catalog.js`: kitalált márkák és modellek (valós autókra emlékeztetnek, de nem másolatok), hibák listája
- `js/view/map3d.js`: 3D térkép (Three.js): épületek, Duna, hidak, hirdetések, ingatlanok, napszakok
- `vendor/three/`: Three.js 0.170 (MIT licenc)
- `assets/brand/`: logók

## Játékszabályok röviden (v0.2)
- Idő: alapsebességen (1×) 1 valós perc = 10 játékperc; 2×, 5×, 10× gyorsítás, szóköz = szünet.
- Nehézség: nehéz 2 000 € + 25 éves autó, utcai parkolás; közepes 6 000 € + 10–15 éves autó + bérelt garázs (2 hely, 300 €/hó); könnyű 20 000 € + 3 éves autó + bérelt telephely (5 hely, 2 000 €/hó) egy 10 éves autóval.
- Havi költség minden hónap 1-jén: bérleti díjak, 600 € megélhetés, 18 €/autó biztosítás és adó. Két egymást követő hónap mínusz = csőd.
- Autót csak a helyszínen lehet venni (8:00–20:00). Ott körbe lehet nézni, szervizben át lehet vizsgáltatni, alkudni lehet (3 ajánlat).
- A rejtett hibák később kiderülhetnek (útközben, állás közben, szervizben, vagy a vevő szerelője találja meg). A kilométeróra is lehet visszatekerve.
- Eladás: hirdetés (15 €), a vevők ajánlatot tesznek, ellenajánlat adható; vagy azonnal felvásárlónak a piaci ár kb. 68%-áért.
- Ingatlanok bérelhetők (2 havi kaució) és megvásárolhatók (+4% illeték és díj).

A logó betűtípusa Anton (SIL Open Font License), görbékké alakítva.
