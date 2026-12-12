"""Renders Spotu's character sheet (five expressions). python3 mascot_sheet.py mascot/spotu-sheet.png"""
import sys, make_reel as m, cairocffi as cairo
W, H = 2400, 1500
surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); cr = cairo.Context(surf)
cr.set_source_rgba(*m.rgb(m.CREAM)); cr.paint()
m.font(cr, 76); cr.set_source_rgba(*m.rgb(m.INK)); cr.move_to(80, 120); m.show(cr, 'Meet Spotu')
m.font(cr, 40, False); cr.set_source_rgba(*m.rgb(m.INK2)); cr.move_to(80, 180); m.show(cr, "StallSpot's mascot: a little market stall that walks to every market in India")
poses = [('happy', 'wave', 'Hello!'), ('wow', 'cheer', 'Found a market!'), ('think', 'idle', 'Hmm, which one?'), ('grin', 'point', 'Over there!'), ('sad', 'idle', 'Market called off')]
for i, (mood, pose, label) in enumerate(poses):
    x = 260 + i * 470
    cr.set_source_rgba(*m.rgb(m.WHITE, .7)); m.ellipse(cr, x, 1180, 190, 30); cr.fill()
    m.spotu(cr, x, 1180, 1.05, 1.0 + i * .37, mood=mood, pose=pose)
    m.text_c(cr, label, x, 1300, 42, m.INK); m.text_c(cr, f'{mood} · {pose}', x, 1352, 30, m.INK2, bold=False)
surf.write_to_png(sys.argv[1])
