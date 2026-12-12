# EngCalc: the device

The device is a **Raspberry Pi**, a 7-inch touch screen and a battery in one case. On power-up it runs EngCalc full screen, with no desktop or browser chrome visible.

## Why a Raspberry Pi and not an Arduino or ESP32?

The features we want are too heavy for small microcontrollers:

- **Symbolic equation solving and differentiation** need a large math library (about 700 KB of code) and plenty of RAM.
- **Function graphing with touch pan/zoom** needs a reasonable graphics processor.
- **Circuit simulation with truth tables and simplification** runs a lot of computation at once.

The Raspberry Pi runs full Linux, so it runs exactly the same program you can try today on a phone, with no changes.

## Components

| Part | Suggested choice | Notes |
|---|---|---|
| Board | **Raspberry Pi 5 (4GB)** or **Pi 4 Model B (4GB)** | The Pi 5 is clearly faster. 2 GB is enough, 4 GB is more comfortable |
| Screen | **Raspberry Pi Touch Display 2 (7")** | Multi-touch, one DSI cable, powered by the board. Rotate it to landscape in settings |
| Alternative screen | Waveshare 7" HDMI, capacitive touch, 1024×600 | Needs an HDMI cable and a USB cable for touch |
| Memory card | 32 GB microSD, class A1 or A2 | |
| Battery | **UPS HAT with two 18650 cells** | Must deliver **at least 5V/3A for a Pi 4** and **5V/5A for a Pi 5** |
| Cells | 2× genuine protected 18650, about 3000 mAh | Avoid unbranded cells |
| Cooling | Heatsink and small fan (for the Pi 5: the official Active Cooler) | The case is closed, so cooling matters |
| Power switch | Small rocker switch on the battery line | |
| Case | 3D printed (PLA or PETG) | Designed after the screen and battery arrive and are measured |
| Optional | Physical keypad on the GPIO | Phase two |

### Battery life (estimate)

| Item | Value |
|---|---|
| Pi 4 + screen consumption | about 4–6 W |
| Energy of two 3000 mAh 18650 cells | 2 × 3.7 V × 3 Ah ≈ 22 Wh |
| After conversion losses (about 85%) | about 19 Wh |
| **Expected battery life** | **3 to 4 hours** |

The Pi 5 draws more, so battery life will be somewhat shorter.

## Setup

1. Install **Raspberry Pi Imager** on a laptop and write **Raspberry Pi OS (64-bit)** to the card. It must be the Desktop image.
2. Connect the screen, boot the board and finish first-time setup (language, Wi-Fi, user name).
3. Copy the whole `engcalc` folder to the Pi, e.g. `/home/pi/engcalc`.
4. Open a terminal and run:

   ```bash
   cd ~/engcalc
   bash pi/setup.sh
   sudo reboot
   ```

5. After the reboot, EngCalc opens full screen by itself.

The app **does not need the internet**. The math library ships inside the folder as `vendor/math.js`.

## Phase two (ideas)

- **Physical keys:** a 5×6 key matrix on the GPIO, with a small Python program mapping each key to a keyboard press.
- **Battery level:** read from the UPS HAT (if it supports I²C) and shown at the top of the screen.
- **AC circuit analysis:** phasors and Bode plots.
- **3D surface plots.**
- **Sequential logic:** flip-flops, counters and a clock.
- **Export:** save truth tables and graphs to a USB stick.
