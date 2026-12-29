"""Typeset the bilingual tea card and draw a tea shoot from quadratic curves."""
from math import sin, pi
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PAPER = "#f5ebd3"
INK = "#2a3830"
TEAL = "#21433e"
BRASS = "#c8a876"
FONT = "data/fonts/TiroDevanagariMarathi-Regular.ttf"


def leaf(draw, base, tip, width):
    dx, dy = tip[0] - base[0], tip[1] - base[1]
    length = (dx * dx + dy * dy) ** .5
    nx, ny = -dy / length, dx / length

    def point(t, side):
        # The offset midrib curves with the lamina.
        bend = sin(pi * t) * width * (.18 + side)
        return base[0] + dx * t + nx * bend, base[1] + dy * t + ny * bend

    edge = [point(i / 60, 1) for i in range(61)]
    edge += [point(i / 60, -1) for i in range(60, -1, -1)]
    draw.polygon(edge, fill="#426054")
    draw.line(edge + edge[:1], fill=BRASS, width=2)
    draw.line([point(i / 30, 0) for i in range(31)], fill="#eee0b6", width=3)
    for i in range(2, 18):
        for side in [-1, 1]:
            t = i / 21
            draw.line([point(t, 0), point(t + .04, side * .52),
                       point(t + .11, side * .94)], fill="#a19e72", width=1)


def draw_card():
    image = Image.new("RGB", (980, 680), PAPER)
    pen = ImageDraw.Draw(image)
    pen.rectangle((12, 12, 967, 667), outline="#afa086", width=2)
    pen.rectangle((600, 22, 956, 656), fill=TEAL)
    pen.ellipse((641, 161, 921, 441), outline="#6f8171", width=1)
    pen.line([(693, 580), (740, 458), (776, 347), (805, 244), (826, 146)], fill=BRASS, width=4)
    leaf(pen, (740, 459), (634, 318), 27)
    leaf(pen, (756, 403), (903, 295), 34)
    leaf(pen, (777, 346), (689, 201), 27)
    leaf(pen, (797, 277), (889, 161), 23)
    leaf(pen, (813, 211), (802, 102), 15)
    for y in [42, 636]:
        pen.line((626, y, 930, y), fill=BRASS, width=1)

    def text(x, y, value, size, color=INK):
        pen.text((x, y), value, font=ImageFont.truetype(FONT, size), fill=color, anchor="lt")

    text(53, 57, "चिया पत्ती", 76)
    text(57, 161, "Tea leaves", 36, "#705540")
    pen.line((55, 232, 544, 232), fill=INK, width=3)
    pen.line((55, 239, 544, 239), fill="#afa086", width=1)
    for y, nepali, english in [(279, "हरियो चिया", "Green tea"), (407, "कालो चिया", "Black tea")]:
        text(55, y, nepali, 48)
        text(57, y + 61, english, 28, "#705540")
    pen.line((55, 548, 544, 548), fill="#afa086", width=1)
    text(55, 591, "तातो पानी", 29)
    text(325, 591, "Hot water", 27)
    image.save(Path("data/demo/tea-card.webp"), lossless=True, method=6)


if __name__ == "__main__":
    draw_card()
