@echo off
setlocal
chcp 65001 >nul
echo EIFORCES - LOT04
echo Fermez le serveur de developpement avant de continuer.
echo Selectionnez le dossier du site qui contient package.json et src.
echo.
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Aucun fichier modifie.
  pause
  exit /b 1
)
node.exe "%~dp0correctif\installer.cjs" "%~1"
set "code=%ERRORLEVEL%"
echo.
pause
exit /b %code%
