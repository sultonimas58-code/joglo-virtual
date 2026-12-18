plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.joglo.virtual"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.joglo.virtual"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }
}
