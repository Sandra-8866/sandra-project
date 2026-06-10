# setup.ps1
# Script to set up Node.js and Rust environments locally.

$ErrorActionPreference = "Stop"

# Create directories
Write-Host "Creating workspace directories..."
New-Item -ItemType Directory -Force -Path ".node-dist" | Out-Null

# 1. Download and Extract Node.js
$nodeZip = ".node-dist\node.zip"
$nodeDest = ".node"
if (-not (Test-Path "$nodeDest\node-v22.12.0-win-x64\node.exe")) {
    Write-Host "Downloading Node.js v22.12.0..."
    Invoke-WebRequest -Uri "https://nodejs.org/dist/v22.12.0/node-v22.12.0-win-x64.zip" -OutFile $nodeZip
    Write-Host "Extracting Node.js..."
    Expand-Archive -Path $nodeZip -DestinationPath $nodeDest
    Remove-Item $nodeZip
    Write-Host "Node.js successfully set up."
} else {
    Write-Host "Node.js already set up."
}

# 2. Download and Install Rust
$cargoBin = "$env:USERPROFILE\.cargo\bin"
if (-not (Test-Path "$cargoBin\cargo.exe")) {
    Write-Host "Downloading rustup-init..."
    $rustupInit = ".node-dist\rustup-init.exe"
    Invoke-WebRequest -Uri "https://win.rustup.rs/x86_64" -OutFile $rustupInit
    Write-Host "Installing Rust (this may take a couple of minutes)..."
    Start-Process -FilePath $rustupInit -ArgumentList "-y --default-toolchain stable --profile minimal" -NoNewWindow -Wait
    Remove-Item $rustupInit
    Write-Host "Rust successfully installed."
} else {
    Write-Host "Rust already installed."
}

# 3. Clean up node-dist
if (Test-Path ".node-dist") {
    Remove-Item -Recurse -Force ".node-dist"
}

Write-Host "Setup complete! Node.js and Rust are ready."
