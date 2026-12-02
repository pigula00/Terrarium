# Terrarium

Mrowisko w szkle na pulpicie Windows. Mały świat w pixel arcie, oglądany z boku, w którym garstka mieszkańców sama żyje, pracuje i rozwija cywilizację. Ty tylko patrzysz.

- **Świat-pierścień** (600 × 140 kafelków), za każdym razem z innym układem krain: łąki, lasy, góry, pustynia, morze, jezioro, jaskinie i złoża.
- **Czas świata** biegnie 6× szybciej niż Twój zegar (doba trwa 4 godziny). Po zamknięciu aplikacji świat nadrabia zaległości.
- **Ludzie z historią**: świat zaczyna dwoje ludzi. Rodzą się dzieci, przychodzą wędrowcy, powstają rodziny, każdy ma imię, zawód i charakter. Kliknij mieszkańca, żeby zobaczyć jego kartę.
- **Kronika**: wszyscy, którzy kiedykolwiek żyli, trafiają do bazy SQLite (`kronika.db`).
- **Rozwój**: od ogniska przez pola, kopalnie, kamienne domy, młyny, kuźnię, mosty i prąd aż po metro, balony i samolot.
- **Pory roku i pogoda**: wiatr, deszcz, śnieg, burze, lód na jeziorze.
- **Koniec i początek**: po mniej więcej tygodniu cywilizacja odlatuje rakietą, ginie w katastrofie albo powoli wygasa, a w jej miejscu rodzi się nowy świat.

Widoki: **tapeta** pod ikonami pulpitu, okrągły **widżet** z całym światem zwiniętym w planetkę albo zwykłe **okno**. Przełącza się je ikoną w zasobniku systemowym.

## Uruchomienie

Wymaga Windows 10/11 i Node.js.

```
npm install
npm start          # tapeta
npm run okno       # okno
```

Szczegóły i plan rozwoju: [PLAN.md](PLAN.md).
