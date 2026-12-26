FROM ubuntu:24.04@sha256:008173c23f95b170204355c12626cb5a965d779a7e1283b09e9cffbb1bf33ca3

# Install the display fixture separately. Let apt resolve the application's
# runtime libraries from its own control file, including dlopen dependencies.
RUN apt-get -qq update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    dbus-x11 at-spi2-core fonts-dejavu-core openbox xserver-xorg-core \
    xserver-xorg-video-dummy x11-utils x11-xserver-utils xsettingsd xdotool
COPY dummy.conf /etc/X11/xorg.conf
COPY startup.sh /test/startup.sh
COPY app.deb /tmp/app.deb
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends /tmp/app.deb
ENTRYPOINT ["bash", "/test/startup.sh"]
