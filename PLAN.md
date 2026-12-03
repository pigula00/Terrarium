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

- [x] 6. Pory roku, pogoda i rozwój cywilizacji
  - rok świata = 28 dni (wiosna, lato, jesień, zima po 7 dni); kolory trawy i liści, kwiaty, kwitnienie, opadanie liści, śnieg, lód na jeziorze, dłuższe dni latem i krótsze zimą
  - pogoda: wiatr i wędrujące chmury (deszcz, śnieg, burze z błyskawicami), w ulewie ludzie chowają się, górnicy pracują dalej; deszcz przyspiesza zboże
  - surowce: drewno, jedzenie, kamień, ruda, metal (stosy widać przy ognisku)
  - odkrycia: pola (3), kopalnia (5), kamienne domy (6), totem (9), młyny (10), łodzie (12), kuźnia (14), mosty (16), piętrowe domy (20), prąd (25)
  - budowle: wieża szybowa i kolejne poziomy kopalni z odnogami do rudy, kuźnia, wiatrak, koło wodne na górskim potoku (później tama z elektrownią wodną), most nad jeziorem, turbiny wiatrowe, linie elektryczne, latarnie
  - najwyżej 4 osady, cmentarz do 24 grobów, las odrasta w miejscu wyciętych drzew
  - testy: `--q=demo=1` (wszystko zbudowane od razu), `rok=0.85` (chwila roku), `pogoda=burza` lub `pogoda=deszcz`, `nieobecnosc=360` (15 dni nadrabiania; z `--log` wypisuje STAN)

- [x] 7. Cykl cywilizacji, ludzie z historią, podziemia i niebo
  - czas świata biegnie 6× szybciej (doba = 4 godziny, rok = 16 dni); nadrabianie po zamknięciu i uśpieniu (do 12 dni świata)
  - każdy świat ma losowy układ krain (ziarno), sprawdzany pod kątem potoku, mostu i miejsc na budowle
  - start od dwojga ludzi; imiona i nazwiska, pary (bez rodzeństwa), dzieci, przybysze z daleka, zawody według potrzeb osady (z nakryciem głowy), cechy charakteru; ok. 150 osób po 40 dniach
  - kronika w SQLite (`%APPDATA%\terrarium\kronika.db`): światy, wszyscy ludzie (rodzice, partner, zawód, przyczyna śmierci, dorobek), zdarzenia
  - kliknięcie w mieszkańca (także na tapecie): karta z podstawami, po rozwinięciu rodzina, zajęcia, dorobek
  - podziemia: węgiel, złoto, świecące kryształy, metro między osadami; kamera w górę i w dół (strzałki, kółko, przeciąganie)
  - niebo: balony i samolot; koniec cyklu po ok. 35–45 dniach (ok. tydzień): odlot rakietą, katastrofa (powódź lub wieczna zima) albo wygaśnięcie; potem nowy świat
  - testy: `koniec=odlot|katastrofa|wygasniecie`, `katastrofa=powodz|zima`, `dzienkonca=N`, `reset=sekundy`, `demo=rakieta&lot=60`, `karta=1`, `kameray=px`, `ziarno=N`; z `nieobecnosc` wypisuje DZIEN (krzywa ludności) i STAN

- [x] Dodatki: autostart przy logowaniu (Harmonogram zadań, przełącznik w zasobniku), tapeta pokazuje się od razu, a nadrabianie idzie po chwili; tapeta na wszystkich monitorach jako jeden pas (równo w pionie); kamera tapety sama płynie powoli w jedną stronę (`dryf=px/s`), po ręcznym przesunięciu stoi minutę; wielkie chwile i start rakiety na chwilę ją zatrzymują; przybliżenie (2–8 px ekranu na piksel): w zasobniku „Przybliżenie”, na tapecie Shift + wciśnięte kółko w górę/dół, w oknie Ctrl+kółko lub +/−; nie dalej niż cały świat naraz (test: `zoom=N`, `zoomdo=N`); tło dopasowane do krainy przed tobą (dalsze łąki, lasy z koronami drzew, ośnieżone góry, wydmy, płaski horyzont morza z wyspami), dwie warstwy z paralaksą przesuwające się płynnie

- [x] Wolny czas: zamiast stać, mieszkańcy budują drobne rzeczy (ławka, klomby, ogródek, studnia, drewutnia, płot i strach na wróble przy polach, drogowskaz, pomost, wieża widokowa, pomnik), robią zapasy drewna, pracują w ogródku, łowią z pomostu, siedzą i rozmawiają przy ognisku, spacerują; dzieci się bawią (z `nieobecnosc` wypisuje RZEMIOSLO i STANY)

- [x] Życie świata: zwierzęta (sarny, zające, kozy według krainy, klucze ptaków, wyskakujące ryby; zagroda z owcami i kurami, pasterz, wilki nocą, pies pasterski), święta (wesela z tańcami, dożynki z wieńcem, pogrzeby z bliskimi nad grobem, fajerwerki w epoce prądu), handel wozami między osadami, kłopoty (pożar chaty gaszony wiadrami, susza z podlewaniem pól, sroga zima), port nad morzem i statki (żaglowce, parowce), okno „Kronika świata” w zasobniku (światy, dzieje, pokolenia, życiorysy, drzewa rodzin). Testy: `swieto=wesele|dozynki|pogrzeb|pozar|susza|port`, `--kronika` 

## Jak wznowić pracę
Przeczytaj ten plik, `git log` pokazuje ostatni działający punkt kontrolny.
Uruchomienie: skrót `Terrarium.lnk` albo `npm start` (tapeta), `npm run okno` (okno).
Testy (okno poza ekranem): `electron . --test --styl=widzet --zrzut=plik.png --po=7` (osobny folder danych).
