Write-Host "Starting frontend auto-fix..." -ForegroundColor Cyan

# 1. Clean old install
if (Test-Path "node_modules") {
    Write-Host "Removing node_modules..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "node_modules"
}

if (Test-Path ".next") {
    Write-Host "Removing .next..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force ".next"
}

if (Test-Path "package-lock.json") {
    Write-Host "Removing package-lock.json..." -ForegroundColor Yellow
    Remove-Item -Force "package-lock.json"
}

# 2. Ensure folders exist
New-Item -ItemType Directory -Force -Path ".\lib" | Out-Null
New-Item -ItemType Directory -Force -Path ".\components\ui" | Out-Null
New-Item -ItemType Directory -Force -Path ".\components\dashboard" | Out-Null

# 3. Fix tsconfig.json
$tsconfig = @'
{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": false,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "baseUrl": ".",
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx"],
  "exclude": ["node_modules"]
}
'@
Set-Content -Path ".\tsconfig.json" -Value $tsconfig -Encoding UTF8
Write-Host "tsconfig.json updated." -ForegroundColor Green

# 4. Create lib/api.ts if missing
if (-not (Test-Path ".\lib\api.ts")) {
    $apiFile = @'
import axios from "axios";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api",
  withCredentials: true,
});

export default api;
'@
    Set-Content -Path ".\lib\api.ts" -Value $apiFile -Encoding UTF8
    Write-Host "Created lib/api.ts" -ForegroundColor Green
} else {
    Write-Host "lib/api.ts already exists, skipped." -ForegroundColor DarkGray
}

# 5. Create components/ui/use-toast.ts if missing
if (-not (Test-Path ".\components\ui\use-toast.ts")) {
    $toastFile = @'
export function useToast() {
  return {
    toast: ({ title, description }: { title: string; description?: string }) => {
      console.log(title, description);
    },
  };
}
'@
    Set-Content -Path ".\components\ui\use-toast.ts" -Value $toastFile -Encoding UTF8
    Write-Host "Created components/ui/use-toast.ts" -ForegroundColor Green
} else {
    Write-Host "components/ui/use-toast.ts already exists, skipped." -ForegroundColor DarkGray
}

# 6. Normalize DashboardShell casing if lowercase version exists
$lowerPath = ".\components\dashboard\dashboardShell.tsx"
$properPath = ".\components\dashboard\DashboardShell.tsx"

if ((Test-Path $lowerPath) -and (-not (Test-Path $properPath))) {
    Rename-Item -Path $lowerPath -NewName "DashboardShell.tsx"
    Write-Host "Renamed dashboardShell.tsx to DashboardShell.tsx" -ForegroundColor Green
} elseif (Test-Path $lowerPath -and Test-Path $properPath) {
    Write-Host "Both dashboardShell.tsx and DashboardShell.tsx exist. Please remove the duplicate manually." -ForegroundColor Red
} else {
    Write-Host "DashboardShell casing check complete." -ForegroundColor DarkGray
}

# 7. Install required packages
Write-Host "Installing dependencies..." -ForegroundColor Yellow
npm install
npm install react react-dom axios
npm install -D typescript @types/react @types/react-dom

# 8. Build to verify
Write-Host "Running build..." -ForegroundColor Yellow
npm run build

Write-Host "Auto-fix completed." -ForegroundColor Cyan
Write-Host "If casing error still remains, do a global search in VS Code for 'dashboardShell' and replace with 'DashboardShell'." -ForegroundColor Magenta