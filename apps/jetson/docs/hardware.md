# Base station hardware: Jetson AGX Xavier on a Connect Tech Rogue-X2

The base station is the brain of many devices: rovers, drones, cameras and sensors. It stays fixed on wall power and
coordinates them over radios and the network. Each device keeps its own small controller (flight controller, ESP32,
Pi) for safety. This page lists what the hardware is, what it can do, and what is wired up today.

Checked 2026-12-09. **Measured** = read from this machine. **Spec** = from the sources at the end.

## Summary

| | |
|---|---|
| Module | NVIDIA Jetson AGX Xavier 16 GB (`p2888-0001`, chip `tegra194`; measured) |
| Carrier | Connect Tech Rogue-X2, AGX108 (device tree `tegra194-agx-cti-AGX108`; measured) |
| Software | Jetson Linux R35.6.2, apt package `nvidia-jetpack 5.1.6-b5`, CTI BSP `AGX-35.6.2-V001` (measured). NVIDIA lists R35.6.2 as JetPack 5.1.5 [N3]; the apt meta-package says 5.1.6. Ubuntu 20.04, kernel 5.10 |
| End of line | JetPack 6 is Orin-only. The NVIDIA module is discontinued (last-time-buy notice on CTI's page [S3]) |
| Storage | 500 GB WD NVMe = the main OS; 32 GB eMMC = bootloader + recovery OS (see `/data/CLAUDE.md`, Storage) |
| Cooling | **None fitted yet.** Stay in `MODE_15W_DESKTOP`; no MAXN / 30 W, no `jetson_clocks` until the XHG306 heatsink + fan is on P11 |

## The Xavier module

| | Spec |
|---|---|
| CPU | 8-core NVIDIA Carmel ARMv8.2, 4 clusters × 2, up to 2.26 GHz; 8 MB L2 + 4 MB L3 [N1]. Measured: 8 cores, 4 online in the 15 W desktop mode |
| GPU | Volta, 512 CUDA cores, 64 Tensor cores, up to 1.37 GHz [N2]; compute capability 7.2 (`sm_72`). Measured max clock in this mode: 676 MHz |
| AI | up to 32 TOPS INT8 (GPU + DLAs) [N1][N2] |
| DLA | 2 deep-learning accelerators, 5 TFLOPS FP16 / 10 TOPS INT8 together [N2]. Measured: `/dev/nvhost-nvdla0`, `nvdla1` |
| PVA | 2 vision accelerators (VPI uses them) [N1]. Measured: `/dev/nvhost-pva0`, `pva1` |
| Memory | 16 GB LPDDR4x, 256-bit, 136.5 GB/s, shared by CPU and GPU [N2]. Measured: 15 GB usable |
| Video encode | HEVC: 4× 4K60, 8× 4K30, 16× 1080p60, **32× 1080p30** [N1][N2]. H.264: 30× 1080p30 [N1] |
| Video decode | HEVC: 2× 8K30, 6× 4K60, **52× 1080p30**. H.264: about 30× 1080p30 [N1][N2] |
| Cameras | 16 MIPI CSI-2 lanes (4×4, 6×2 or 6×1 cameras at once), up to 6 active streams, 16 virtual channels [N1][N2] |
| Power modes | 10 W, 15 W, 30 W [N2]. Measured `nvpmodel` modes: MAXN, 10 W, 15 W, 30 W (all / 6 / 4 / 2 cores), 15 W desktop (current, id 7) |

What this means for the base station: decoding is the strong point. In principle it can take in dozens of 1080p
camera streams from devices and re-encode several for the dashboard. Every stream it runs a model on (detection,
SLAM) costs GPU time, which is the real limit; and without cooling, keep loads short.

## The Rogue-X2 carrier: every connector

| Ref | What | Status here (measured) |
|---|---|---|
| P6 | Power in: 9–19 V DC, 4-pin Mini-Fit Jr, reverse-polarity protected [S1]. 14–19 V needed for full camera load | 12 V 3 A brick (36 W): enough for 15 W mode, NOT for 30 W + cameras. CTI's PSU is 19 V / 120 W (MSG085) |
| J1A | Gigabit Ethernet, RJ45 (module's own MAC) [S1] | `eth0`, 1 Gb/s (the LAN address is in the local CLAUDE.md, not in this public repo) |
| J1B | Second Gigabit Ethernet, Intel I210 on PCIe [S1] | **Not detected** (`lspci` shows only the NVMe). To check: cable, device-tree profile (`sudo cti-agx-fdt.sh`), or board variant |
| J2 | M.2 M-key 2280, NVMe only (no SATA) [S1] | WD `WDS500G3X0C` 500 GB NVMe (SanDisk controller). Measured link: **PCIe Gen 3 x4** (the guide says x2 in one place, x4 in another) |
| P10 | M.2 E-key 2230: PCIe x1 + USB 2.0, for a Wi-Fi/Bluetooth card [S1] | **Empty**: no Wi-Fi or Bluetooth |
| P8 | PCIe x8 edge connector for an add-in card (x1/x4/x8) [S1] | Empty |
| J3 | USB 3.1 Type-C: host port, and the flashing (OTG) port in recovery mode; 1.5 A [S1] | Nothing plugged in |
| J4A, J4B | 2× USB 3.1 Gen 2 Type-C host ports; 3 A on one port or 1.5 A each; only 2 of the 3 USB ports at 10 Gb/s at once [S1] | Nothing plugged in. Measured: USB 3.1 (10 Gb/s) and USB 2.0 root hubs |
| P4 | Micro-USB debug console (FTDI, UART3) [S1] | Use it when there is no screen (UEFI has no HDMI output on CTI boards [S5]) |
| P5A, P5B | 2× HDMI (1.4a; dual display) [S1] | `HDMI-0` connected 1920×1080, `HDMI-1` free. HDMI audio present |
| P1 | Camera expansion, 120-pin Samtec: 8 CSI ports, 6× 2-lane or 4× 4-lane at once; 12 V 2 A for cameras [S1] | **No cameras.** `nvcsi` driver loaded, no `/dev/video*`. Needs an adapter (CTI FPA4A for Framos, JCB002 for GMSL) and its device-tree profile |
| P3 | MISC I/O, 20-pin Samtec: 2× 3.3 V UART, 1× I2C, 1× SPI, 4× GPIO [S1] | UART1 = `/dev/ttyTHS0`, UART2 = `/dev/ttyTHS1` (RTS/CTS), I2C = `i2c-0`, GPIO = `gpiochip2`: all present. SPI controller enabled but `/dev/spidev0.0` absent (load the `spidev` module) |
| P2 | 2× isolated CAN 2.0b, 6-pin Samtec [S1] | Both controllers enabled in the device tree (`mttcan@c310000`, `@c320000`); driver not loaded, so no `can0`/`can1` yet (`sudo modprobe mttcan`) |
| S2 | CAN 120 Ω termination DIP switches, off by default [S1] | Unknown (check the switches) |
| S7 | microSD or UFS card slot [S1] | Empty |
| P7 | RTC backup battery, 3 V PicoBlade [S1] | Unknown whether fitted (`rtc0`, `rtc1` exist) |
| P11 | 12 V PWM fan, 4-pin PicoBlade (for the XHG306 active heatsink) [S1] | **Empty: fit cooling before heavy work** |
| P12, S3/S6/S5 | External power/reset/recovery header; Power, Reset, Force-recovery buttons [S1] | Recovery button + USB-C J3 = how to reflash the eMMC from a PC |
| S1 | Power-on DIP switch (auto or manual power-on) [S1] | Unknown |
| LEDs | D6 NVMe activity, D9 input power, D10 system power [S1] | |

Carrier: 119.5 × 105 mm, −40 to +85 °C (carrier only; the module is −25 to 80 °C) [S1][N1]. Not on this board:
audio jack, SIM, RS-232/485, PoE, GMSL (needs the JCB002 adapter) [S1][S5].

## What a "brain of many devices" can plug into

| Link to devices | How on this hardware |
|---|---|
| Wired LAN (Pis, IP cameras, routers, radios with Ethernet) | J1A today; J1B once detected |
| Wi-Fi / Bluetooth | P10 M.2 E-key card (empty), or a USB adapter, or a Pi / router on the LAN |
| Telemetry radios (SiK, ELRS, LoRa/mLRS, ESP32 DroneBridge) | USB (J4A/J4B) or 3.3 V UART on P3 (`ttyTHS0`/`ttyTHS1`) |
| CAN devices (motor controllers, DroneCAN) | P2, after `modprobe mttcan` and setting the termination |
| Cameras on the base station itself | CSI via P1 + adapter, or USB / network cameras |
| Sensors (I2C/SPI/GPIO) | P3 |
| More I/O (10 GbE, capture card, extra NVMe) | P8 PCIe x8 slot |

## To do / unknown

- Fit the XHG306 heatsink + fan (P11) and a stronger PSU (14–19 V, ≥ 75 W) before MAXN or cameras.
- Find out why J1B (second Ethernet) is not detected.
- CAN and SPI: load `mttcan` / `spidev` when a device needs them.
- Inconsistent in CTI's documents: the M.2 E-key PCIe generation (Gen 1 vs Gen 3) and the P8 slot generation
  (Gen 2 vs Gen 3); HDMI 1.4a listed with 4K60.
- NVIDIA lists newer Xavier releases (L4T 35.6.4 / 35.6.5 / 35.7.0 = JetPack 5.1.6–5.1.8) but CTI's newest BSP for this
  board is 35.6.2 [S4][N4]. Upgrading means a reflash with a CTI BSP; plain `apt upgrade` is not supported.

## Sources

- [S1] Connect Tech, Rogue-X2 Users Guide CTIM-00087: https://connecttech.com/ftp/pdf/AGX108-CTIM-00087.pdf (read 2026-12-09; key specs re-checked against the PDF text)
- [S2] Connect Tech, Rogue-X2 product brief: https://connecttech.com/pdf/AGX108_Rogue-X2.pdf
- [S3] Product page: https://connecttech.com/product/rogue-x2-carrier-for-nvidia-jetson-agx-xavier/
- [S4] CTI L4T BSPs: https://connecttech.com/resource-center/l4t-board-support-packages/
- [S5] CTI release notes AGX-35.6.2: https://connecttech.com/ftp/Drivers/L4T-Release-Notes/Jetson-AGX-Xavier/AGX-35.6.2.pdf
- [N1] NVIDIA Jetson AGX Xavier Series datasheet DS-09654-002 v1.6 (third-party mirror): https://openzeka.com/wp-content/uploads/2021/12/Jetson-AGX-Xavier-Series-Datasheet_DS09654002v1.6.pdf
- [N2] https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-agx-xavier/
- [N3] https://developer.nvidia.com/embedded/jetson-linux-r3562
- [N4] https://developer.nvidia.com/embedded/jetpack-archive
