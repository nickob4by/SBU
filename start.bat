@echo off
echo ========================================================
echo   DASURECO Solar Business Unit (SBU) System Launcher
echo ========================================================
echo.

echo Starting Rust Axum Backend Engine on port 8080...
start "SBU Rust Backend" cmd /k "cd sbu-backend && cargo run"

timeout /t 3 >nul

echo Starting Vite React Frontend on port 3000...
start "SBU Web Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo System started successfully!
echo Frontend: http://localhost:3000
echo Rust API: http://localhost:8080
echo.
pause
