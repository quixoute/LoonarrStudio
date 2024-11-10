const { signFile } = require('electron-builder');
const path = require('path');

async function signApplication() {
  const options = {
    appId: 'com.yourcompany.loonarrstudio',
    productName: 'Loonarr Studio',
    copyright: 'Copyright © 2024 [Your Company]',
    win: {
      certificateFile: path.join(__dirname, '../certificates/windows.pfx'),
      certificatePassword: process.env.WINDOWS_CERTIFICATE_PASSWORD,
      signDlls: true,
    },
    mac: {
      identity: 'Developer ID Application: Your Company (XXXXXXXXXX)',
      hardenedRuntime: true,
      entitlements: 'entitlements.mac.plist',
      entitlementsInherit: 'entitlements.mac.plist',
    }
  };

  await signFile(options);
}

signApplication(); 