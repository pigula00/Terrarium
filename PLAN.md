# Terrarium – plan

## Idea
Mrowisko w szkle na pulpicie. Zamknięty, mały świat w **pixel arcie, widziany z boku**
(przekrój: niebo, powierzchnia, podziemia). Żyje w nim garstka istot, które chodzą, zbierają,
kopią, budują i wydeptują ścieżki. Patrzysz bez czytania: zmiany widać na ekranie, a nie w tekście.

Zasady:
- **Akwarium, a nie kosmos.** Jeden świat żyjący tygodniami, bez losowych resetów.
- **Mało tekstu.** Najwyżej kilka podpisanych chwil dziennie.
- **Ślady się kumulują.** Ścieżki, korytarze, chaty, groby, ruiny; po tygodniu widać historię.
- **Czas w rytmie twojego dnia.** U ludu jest ta sama godzina co u ciebie.

## Świat
- Pas **ok. 600 × 140 kafelków** (2,5 ekranu), którego koniec łączy się z początkiem (pierścień).
- Krainy: łąka z obozem, las, góry ze śniegiem, pustynia, morze z plażami, jezioro; pod ziemią jaskinie i złoża.
- Pora dnia zależy od miejsca na pierścieniu: noc wędruje dookoła świata.

## Widoki
- **Tapeta:** płaski wycinek świata, ok. 12 px ekranu na kafelek, kamera powoli podąża za życiem.
- **Widżet:** cały pas zwinięty w okrągłą planetkę (dzień z jednej strony, noc z drugiej).

## Etapy
- [x] 0. Porządki: nowy projekt, git, plan
- [x] 1. Makieta: pierścień z krainami, płaski widok z zawijaniem, planetka, dzień/noc, kilka istot
- [x] 2. Życie obozu: zbieranie, rąbanie, kopanie, chaty, ścieżki, narodziny (trwałe, z zapisem)
  - praca tylko gdy czegoś brakuje (jedzenie, opał, drewno na chatę), resztę czasu odpoczynek
  - zapis co 30 s w `%APPDATA%\terrarium`, nadrabianie do 3 dób nieobecności
- [x] 3. Tapeta i widżet w aplikacji: ikona w zasobniku, tapeta pod ikonami, widżet na pulpicie / na wierzchu, okno; wstrzymanie rysowania, gdy pulpit jest zasłonięty
- [x] 4. Upływ pokoleń: życie 18–30 dni, siwi starsi z laską, groby przy osadzie, nowe osady (wędrówka grupy), odwiedziny, ruiny opuszczonych osad, odnawianie lasu i zarastanie ścieżek
- [x] 5. Rzadkie wielkie chwile z podpisem (kamera płynie na miejsce, streszczenie po nieobecności) i powolny rozwój: pola (dzień 3), kamienne domy (6), totem (9), łodzie i rybacy (12)

## Jak wznowić pracę
Przeczytaj ten plik, `git log` pokazuje ostatni działający punkt kontrolny.
Uruchomienie: skrót `Terrarium.lnk` albo `npm start` (tapeta), `npm run okno` (okno).
Testy (okno poza ekranem): `electron . --test --styl=widzet --zrzut=plik.png --po=7` (osobny folder danych).
