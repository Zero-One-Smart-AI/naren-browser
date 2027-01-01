plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "pro.naren.browser"; compileSdk = 36
    defaultConfig { applicationId = "pro.naren.browser"; minSdk = 26; targetSdk = 36; versionCode = 14; versionName = "1.6.2" }
    // The signing key is never in the project: pass its place and passwords as environment variables.
    signingConfigs { create("release") { System.getenv("NAREN_KEYSTORE")?.let { storeFile = file(it); storePassword = System.getenv("NAREN_STORE_PASS"); keyAlias = "naren-browser"; keyPassword = System.getenv("NAREN_STORE_PASS") } } }
    buildTypes { release { isMinifyEnabled = true; isShrinkResources = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt")); if (System.getenv("NAREN_KEYSTORE") != null) signingConfig = signingConfigs.getByName("release") }; debug { applicationIdSuffix = ".debug" } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { buildConfig = true }
    androidResources { noCompress += "bin" }
    lint { abortOnError = true; checkReleaseBuilds = false }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
dependencies { implementation("androidx.webkit:webkit:1.14.0"); testImplementation("junit:junit:4.13.2"); testImplementation("org.json:json:20240303") }
