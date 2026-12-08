# Deployment

## Prepare

- Choose the Expo organisation and project and run `eas init` to link this checkout. The configured Android application ID and iOS bundle identifier are both `in.gigworkeros.app`. Verify control and availability before making a signed build.
- Set the two Expo public Supabase values for preview and production in EAS. Apply database migrations and deploy the account deletion function.
- Review the icon and native splash on both OSes. Prepare listing screenshots, support details, a public privacy-policy URL, store disclosures, Play Data Safety and Apple App Privacy responses.
- Run typecheck, lint, automated tests and platform exports. Test SMS delivery and deletion in a hosted development project. Verify file sharing, receipt selection, notification permission and scheduled delivery on physical devices.

## Android

Run `eas build --platform android --profile preview` for an internal APK. Run `eas build --platform android --profile production` for a signed Play Store bundle. Supply the Play developer account and Android signing setup, and review Play testing and release requirements before submission.

## iOS

Run `eas build --platform ios --profile preview` with registered devices for internal testing. Run `eas build --platform ios --profile production` with the app’s Apple Developer credentials and signing assets. Use TestFlight before App Store review.

A JavaScript bundle export is a compile check. Signed build, installation, store submission and store approval are separate release steps.
