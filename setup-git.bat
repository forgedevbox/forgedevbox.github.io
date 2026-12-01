@echo off
cd /d C:\personal-projects\devforge-tools
git init -b main
git remote add origin https://github.com/forgedevbox/forgedevbox.github.io.git
git add .
git commit -m "feat: ForgeDevBox — 16 Rust/WASM tools, 4 SEO guides, GitHub Pages deployment"
echo.
echo ============================================
echo Git setup complete!
echo Now run: git push -u origin main
echo ============================================
