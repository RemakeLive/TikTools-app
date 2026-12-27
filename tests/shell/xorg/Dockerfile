FROM ubuntu:24.04@sha256:008173c23f95b170204355c12626cb5a965d779a7e1283b09e9cffbb1bf33ca3 AS display

# Install the display fixture separately. Let apt resolve the application's
# runtime libraries from its own control file, including dlopen dependencies.
RUN apt-get -qq update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    dbus-x11 at-spi2-core fonts-dejavu-core openbox xserver-xorg-core \
    xserver-xorg-video-dummy x11-utils x11-xserver-utils xsettingsd xdotool \
    xcursor-themes
COPY dummy.conf /etc/X11/xorg.conf
COPY startup.sh /test/startup.sh
COPY shared-x11.sh /test/shared-x11.sh
ENTRYPOINT ["bash", "/test/startup.sh"]

FROM display AS desktop
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    libgtk-3-0t64 libwebkit2gtk-4.1-0 libasound2t64 libxkbcommon-x11-0

FROM display AS installer
COPY app.deb /tmp/app.deb
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends /tmp/app.deb
