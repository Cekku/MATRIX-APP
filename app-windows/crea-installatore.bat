@echo off
rem Crea l'installatore Windows della Matrix con i file attuali del sito.
rem Serve solo Node. Il risultato sta in app-windows\dist: Matrix-Setup-<versione>.exe, .blockmap e latest.yml
rem (tutti e tre vanno nella Release di GitHub, insieme a Matrix.apk).
cd /d "%~dp0"
if not exist node_modules call npm install --no-audit --no-fund || ( pause & exit /b 1 )
if not exist node_modules\electron\dist\electron.exe call node node_modules\electron\install.js || ( pause & exit /b 1 )
call node crea.mjs || ( pause & exit /b 1 )
echo.
echo Installatore pronto in app-windows\dist
pause
