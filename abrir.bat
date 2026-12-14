@echo off
rem Abre o deferida. em http://localhost:5174 (feche a janela "deferida - servidor" para parar)
cd /d "%~dp0"
start "deferida - servidor" /min python -m http.server 5174
timeout /t 1 /nobreak >nul
start "" http://localhost:5174
