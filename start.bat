@echo off
setlocal
cd /d "%~dp0"
title TravelOS

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js not found. Install the LTS version from https://nodejs.org
  echo  then run start.bat again.
  echo.
  pause
  exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit((a==22&&b>=13)||(a==24&&b>=3)||a>=26?0:1)"
if errorlevel 1 (
  echo.
  echo  Your Node.js version is not supported:
  node -v
  echo  Install Node.js 24 LTS from https://nodejs.org
  echo.
  pause
  exit /b 1
)

if exist "node_modules\.package-lock.json" goto menu
echo.
echo  First run: installing packages. This can take a few minutes.
echo.
call npm install
if errorlevel 1 (
  echo.
  echo  npm install failed. Copy the messages above.
  echo.
  pause
  exit /b 1
)

:menu
echo.
echo  ===== TravelOS =====
echo   1  Browser on this computer
echo   2  Phone, same Wi-Fi  (scan QR with Expo Go)
echo   3  Phone, other network  (slower)
echo   4  Clear cache and start
echo   5  Run tests
echo   Q  Quit
echo.
choice /c 12345Q /n /m " Choose 1-5 or Q: "
if errorlevel 6 exit /b 0
if errorlevel 5 goto tests
if errorlevel 4 goto clean
if errorlevel 3 goto tunnel
if errorlevel 2 goto phone

call npx expo start --web
goto done

:phone
call npx expo start
goto done

:tunnel
call npx expo start --tunnel
goto done

:clean
call npx expo start -c
goto done

:tests
call npm test
call npm run typecheck
echo.
pause
goto menu

:done
echo.
echo  Stopped.
pause
