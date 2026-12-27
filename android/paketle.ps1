# Android paketini derler, imzalar ve proje klasörünün yanına koyar.
param(
  [string]$Sdk='C:/Program Files (x86)/Android/android-sdk',
  [string]$Jdk='C:/Program Files/Android/openjdk/jdk-21.0.8',
  [string]$KeyFolder=(Join-Path $HOME 'DersDefteri/android-imza'),
  [string]$Output=(Join-Path $PSScriptRoot '../../DersDefteri-Android.apk')
)
$ErrorActionPreference='Stop'
$env:JAVA_HOME=$Jdk
$toolsDir="$Sdk/build-tools/36.0.0"
$androidJar="$Sdk/platforms/android-35/android.jar"
$key="$KeyFolder/ders-release.p12"
$secretFile="$KeyFolder/signing.xml"
foreach($file in $key,$secretFile){if(!(Test-Path $file)){throw "İmza dosyası bulunamadı: $file"}}
function Check([string]$step){if($LASTEXITCODE -ne 0){throw "$step başarısız ($LASTEXITCODE)"}}

Push-Location (Join-Path $PSScriptRoot '..')
try{node android/build.mjs;Check 'Arayüz derlemesi'}finally{Pop-Location}

$stage=Join-Path ([IO.Path]::GetTempPath()) ('ders-defteri-apk-'+[Guid]::NewGuid())
try{
foreach($name in 'classes','dex'){New-Item -ItemType Directory -Force (Join-Path $stage $name)|Out-Null}
$sources=(Get-ChildItem "$PSScriptRoot/src/*.java").FullName
& "$Jdk/bin/javac.exe" --release 8 -encoding UTF-8 -nowarn -classpath $androidJar -d "$stage/classes" $sources
Check 'Java derlemesi'
& "$Jdk/bin/jar.exe" cf "$stage/mobile.jar" -C "$stage/classes" .
Check 'Java paketi'
& "$toolsDir/d8.bat" --release --min-api 26 --lib $androidJar --output "$stage/dex" "$stage/mobile.jar"
Check 'DEX'
& "$toolsDir/aapt2.exe" compile --dir "$PSScriptRoot/res" -o "$stage/resources.zip"
Check 'Kaynak derlemesi'
& "$toolsDir/aapt2.exe" link -I $androidJar --manifest "$PSScriptRoot/AndroidManifest.xml" -o "$stage/unsigned.apk" "$stage/resources.zip"
Check 'APK'

# aapt2 Windows'ta alt klasörleri ters eğik çizgiyle yazar ve Android bu dosyaları bulamaz.
# Bu yüzden assets dosyaları pakete burada, düz eğik çizgiyle eklenir.
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
$assets=(Resolve-Path "$PSScriptRoot/assets").Path
$archive=[IO.Compression.ZipFile]::Open("$stage/unsigned.apk",[IO.Compression.ZipArchiveMode]::Update)
try{
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,"$stage/dex/classes.dex",'classes.dex')|Out-Null
  foreach($file in Get-ChildItem $assets -Recurse -File){
    $entry='assets/'+$file.FullName.Substring($assets.Length+1).Replace('\','/')
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$entry)|Out-Null
  }
}finally{$archive.Dispose()}
& "$toolsDir/zipalign.exe" -f 4 "$stage/unsigned.apk" "$stage/aligned.apk"
Check 'Hizalama'
$env:DERS_APK_PASSWORD=[Net.NetworkCredential]::new('',(Import-Clixml $secretFile)).Password
try{
  & "$toolsDir/apksigner.bat" sign --ks $key --ks-pass env:DERS_APK_PASSWORD --out "$stage/signed.apk" "$stage/aligned.apk"
  Check 'İmzalama'
}finally{Remove-Item Env:DERS_APK_PASSWORD}
& "$toolsDir/apksigner.bat" verify "$stage/signed.apk"
Check 'İmza doğrulama'
Copy-Item -LiteralPath "$stage/signed.apk" -Destination $Output -Force
}finally{if(Test-Path -LiteralPath $stage){Remove-Item -LiteralPath $stage -Recurse -Force}}
Write-Output "Hazır: $([IO.Path]::GetFullPath($Output))"
