plugins {
    java
    checkstyle
    id("org.springframework.boot") version "4.1.3"
    id("io.spring.dependency-management") version "1.1.7"
}

group = "com.moco"
version = "0.1.0"

java.toolchain.languageVersion.set(JavaLanguageVersion.of(21))

repositories { mavenCentral() }

dependencyLocking {
    lockAllConfigurations()
    lockMode.set(LockMode.STRICT)
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    implementation("org.flywaydb:flyway-database-postgresql")
    implementation("com.anthropic:anthropic-java:3.17.0")
    runtimeOnly("org.postgresql:postgresql")
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.security:spring-security-test")
    testRuntimeOnly("com.h2database:h2")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

checkstyle {
    toolVersion = "10.21.4"
    configFile = file("../policy/checkstyle.xml")
    maxWarnings = 0
}

tasks.test { useJUnitPlatform() }

// 운영자가 대시보드에서 내려받는 convert-workshop-app 스킬 묶음 (레포의 스킬 폴더를 그대로 zip)
val skillZip by tasks.registering(Zip::class) {
    from(rootDir.resolve("../.agents/skills/convert-workshop-app")) {
        into("convert-workshop-app")
        exclude("**/__pycache__/**", "**/node_modules/**", "**/.DS_Store")
    }
    archiveFileName.set("convert-workshop-app.zip")
    destinationDirectory.set(layout.buildDirectory.dir("generated/skill/skills"))
    isPreserveFileTimestamps = false
    isReproducibleFileOrder = true
}
sourceSets.main { resources.srcDir(layout.buildDirectory.dir("generated/skill")) }
tasks.processResources { dependsOn(skillZip) }
