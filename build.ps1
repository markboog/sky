$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location $PSScriptRoot
$env:JAVA_HOME = (Resolve-Path '.build/jdk-17.0.18+8').Path
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$tools = '.build/android-15'
$platform = '.build/android-35/android.jar'
New-Item -Force -ItemType Directory -Path .build/classes,.build/generated,.build/dex | Out-Null
& "$tools/aapt2.exe" compile --dir android/res -o .build/resources.zip
New-Item -ItemType Directory -Force .build/assets | Out-Null
Copy-Item docs/* .build/assets
if (Test-Path .build/writers.json) { Copy-Item .build/writers.json .build/assets/writers.json }
if (Test-Path .build/aliases.json) { Copy-Item .build/aliases.json .build/assets/aliases.json }
& "$tools/aapt2.exe" link -I $platform --manifest android/AndroidManifest.xml --java .build/generated -A .build/assets -o .build/base.apk .build/resources.zip
javac -encoding UTF-8 -source 11 -target 11 -classpath "$platform;.build/rhino.jar" -d .build/classes .build/generated/org/markboog/sky/R.java android/src/*.java
jar cf .build/app.jar -C .build/classes .
& "$tools/d8.bat" --min-api 26 --lib $platform --output .build/dex .build/app.jar .build/rhino.jar
jar uf .build/base.apk -C .build/dex classes.dex
& "$tools/zipalign.exe" -f 4 .build/base.apk .build/aligned.apk
if (!(Test-Path .build/sky.keystore)) {
    keytool -genkeypair -keystore .build/sky.keystore -storepass android -alias sky -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Sky Local Development'
}
& "$tools/apksigner.bat" sign --ks .build/sky.keystore --ks-pass pass:android --out .build/sky.apk .build/aligned.apk
& "$tools/apksigner.bat" verify --verbose .build/sky.apk
