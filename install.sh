#!/bin/bash

# Vodoliy Analytics - Node.js Installation Script

echo "🚀 Installing Vodoliy Analytics - Node.js Version"
echo "=================================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16.0.0 or higher."
    echo "   Visit: https://nodejs.org/"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2)
REQUIRED_VERSION="16.0.0"

if [ "$(printf '%s\n' "$REQUIRED_VERSION" "$NODE_VERSION" | sort -V | head -n1)" != "$REQUIRED_VERSION" ]; then
    echo "❌ Node.js version $NODE_VERSION is too old. Please upgrade to $REQUIRED_VERSION or higher."
    exit 1
fi

echo "✅ Node.js version $NODE_VERSION detected"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -eq 0 ]; then
    echo "✅ Dependencies installed successfully"
else
    echo "❌ Failed to install dependencies"
    exit 1
fi

# Check if idname.csv exists
if [ ! -f "idname.csv" ]; then
    echo "⚠️  Warning: idname.csv not found in current directory"
    echo "   Please copy idname.csv to this directory before running the application"
else
    echo "✅ idname.csv found"
fi

echo ""
echo "🎉 Installation completed successfully!"
echo ""
echo "To run the application:"
echo "  npm start"
echo ""
echo "For development mode:"
echo "  npm run dev"
echo ""
echo "Make sure idname.csv is in this directory before running!"
