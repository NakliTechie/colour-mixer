# Source before any Gradle command in this project.
#   . ./android-env.sh
# The Gradle dependency cache is several GB, so it lives on the Models2 SSD
# rather than the internal disk.
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
export ANDROID_HOME=/Users/chiragpatnaik/Library/Android/sdk
export GRADLE_USER_HOME=/Volumes/Models2/build/colour-mixer/gradle-home
export PATH="$JAVA_HOME/bin:$PATH"
