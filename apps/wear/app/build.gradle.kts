plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La chiave di caricamento resta fuori dal repository: percorso e password arrivano dall'ambiente.
val keystore: String? = System.getenv("KOOLLECTOR_KEYSTORE")

android {
    namespace = "com.koollector.wear"
    compileSdk = 36

    defaultConfig {
        // Lo stesso dell'app per telefono: su Google Play sono la stessa app.
        applicationId = "com.koollector.app"
        minSdk = 30
        targetSdk = 35
        // Google Play non accetta due pacchetti con lo stesso numero: quelli dell'orologio partono da un milione.
        versionCode = 1_000_002
        versionName = "1.1.0"
    }

    signingConfigs {
        if (keystore != null) create("upload") {
            storeFile = file(keystore)
            storePassword = System.getenv("KOOLLECTOR_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("KOOLLECTOR_KEY_ALIAS")
            keyPassword = System.getenv("KOOLLECTOR_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("upload")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    testOptions.unitTests {
        isIncludeAndroidResources = true
        all { it.systemProperty("robolectric.graphicsMode", "NATIVE") }
    }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.customview:customview:1.1.0")
    implementation("androidx.wear:wear:1.3.0")
    implementation("com.google.android.gms:play-services-wearable:19.0.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
}
