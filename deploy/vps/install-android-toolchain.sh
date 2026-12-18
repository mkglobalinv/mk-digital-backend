#!/usr/bin/env bash
# One-time: installs Java 17, Gradle and the Android SDK so the server can build reseller APK + AAB files.
# Usage (as root): bash install-android-toolchain.sh
set -euo pipefail
SDK=/opt/android-sdk
GRADLE_VER=8.11.1
CMDLINE_ZIP=commandlinetools-linux-11076708_latest.zip

apt-get update -y
apt-get install -y openjdk-17-jdk-headless unzip curl

if [ ! -d /opt/gradle-$GRADLE_VER ]; then
  curl -fsSL -o /tmp/gradle.zip https://services.gradle.org/distributions/gradle-$GRADLE_VER-bin.zip
  unzip -q /tmp/gradle.zip -d /opt && rm /tmp/gradle.zip
fi
ln -sf /opt/gradle-$GRADLE_VER/bin/gradle /usr/local/bin/gradle

if [ ! -x $SDK/cmdline-tools/latest/bin/sdkmanager ]; then
  mkdir -p $SDK/cmdline-tools
  curl -fsSL -o /tmp/cmdtools.zip https://dl.google.com/android/repository/$CMDLINE_ZIP
  unzip -q /tmp/cmdtools.zip -d $SDK/cmdline-tools && mv $SDK/cmdline-tools/cmdline-tools $SDK/cmdline-tools/latest && rm /tmp/cmdtools.zip
fi
export ANDROID_HOME=$SDK
yes | $SDK/cmdline-tools/latest/bin/sdkmanager --licenses >/dev/null || true
$SDK/cmdline-tools/latest/bin/sdkmanager "platforms;android-36" "build-tools;36.0.0" "platform-tools"

# Optional: real phone screenshots for the Play Store listing (Chromium via Playwright, installed beside the backend)
BACKEND_DIR="${BACKEND_DIR:-/root/9jasub-release/mk-digital-backend}"
if [ -d "$BACKEND_DIR" ]; then
  ( cd "$BACKEND_DIR" && npm install playwright --no-save >/dev/null 2>&1 && npx playwright install --with-deps chromium >/dev/null 2>&1 ) \
    && echo "Screenshot support installed." || echo "Screenshot support NOT installed (optional) - builds still work."
fi

ENVF="$BACKEND_DIR/.env"
add() { grep -q "^$1=" "$ENVF" 2>/dev/null || echo "$1=$2" >> "$ENVF"; }
add ENABLE_EXPERIMENTAL_NATIVE_GRADLE true
add ANDROID_HOME "$SDK"
add ANDROID_BUILD_TOOLS 36.0.0
add GRADLE_BIN /usr/local/bin/gradle
add APP_KEY_SECRET "$(openssl rand -hex 32)"
echo "Settings added to $ENVF (existing values were kept). IMPORTANT: back up APP_KEY_SECRET from that file."
pm2 restart all --update-env >/dev/null 2>&1 || true
java -version 2>&1 | head -1; gradle -v | grep Gradle
echo "ALL DONE - Premium app builder is ready."
