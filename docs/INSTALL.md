# Installing Automatonic

- **Windows 10 and 11**:
  [Automatonic-Windows.exe](https://github.com/XelXen/automatonic/releases/latest/download/Automatonic-Windows.exe)
- **macOS 13.3 and newer**, for Apple and for Intel chips:
  [Automatonic-macOS.dmg](https://github.com/XelXen/automatonic/releases/latest/download/Automatonic-macOS.dmg)
- **Linux from 2024 on**:
  [Automatonic-Linux.AppImage](https://github.com/XelXen/automatonic/releases/latest/download/Automatonic-Linux.AppImage),
  or for Debian 13, Ubuntu 24.04 and their kin
  [Automatonic-Linux.deb](https://github.com/XelXen/automatonic/releases/latest/download/Automatonic-Linux.deb)
- **A web server of your own**:
  [Automatonic-Web.zip](https://github.com/XelXen/automatonic/releases/latest/download/Automatonic-Web.zip),
  plain files that can be put anywhere

## Your system will warn you

It does not know who made this. To be known takes a certificate that costs money every year,
and this game makes none.

- **Windows** says that it protected your PC. Choose _More info_, then _Run anyway_.
- **macOS** refuses at first. Open _System Settings_, then _Privacy & Security_, and choose
  _Open Anyway_ further down.
- **Linux** has to be told that the AppImage is a program:
  `chmod +x Automatonic-Linux.AppImage`

You do not have to trust us, either. Everything is built in the open, by
[GitHub](https://github.com/XelXen/automatonic/actions/workflows/release.yml) and not on
somebody's laptop, and GitHub vouches for the result:

```sh
gh attestation verify Automatonic-Windows.exe --repo XelXen/automatonic
```

## Good to know

- The app never goes online, not even to look for a newer version. The help sheet (`?`) has a
  link to all of them. Install a new one over the old one; your drops stay.
- Your drop is saved every twenty seconds, and when you close the window. Pictures go to
  _Automatonic_ among your other pictures.
- The app borrows its picture from the web view of your system. Windows 11 always has one, and
  where it is missing, the installer gets it from Microsoft.
