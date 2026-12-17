from math import cos, sin, pi, tau
from pathlib import Path
import struct
import zlib

import mapbox_earcut
import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from scipy.interpolate import CubicSpline
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient


silver = (190, 130)
chrome = (140, 220)
nylon = (235, 38)
rubber = (32, 24)
black = (24, 54)
board = (57, 40)
ceramic = (200, 45)
vertices = []
faces = []
vertex_count = 0
origin = np.zeros(3)
frame = np.eye(3)
front = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]])
side = np.roll(np.eye(3), 1, axis=0)


def rotate(a):
    return np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def mesh(points, normals, indices, material):
    global vertex_count
    points = np.asarray(points).reshape(-1, 3)
    normals = np.broadcast_to(normals, points.shape)
    faces.append(np.int32(indices).reshape(-1, 3) + vertex_count)
    vertex_count += len(points)
    vertices.append(np.column_stack((points @ frame.T + origin, normals @ frame.T,
                                     np.tile(material, (len(points), 1)))))


def strip(a, b, na, nb, material):
    i = np.arange(len(a))
    j = np.roll(i, -1)
    mesh(np.vstack((a, b)), np.vstack((na, nb)), np.stack(
        (i, j, j + len(a), i, j + len(a), i + len(a)), axis=1), material)


def disc(x, y, r):
    return Point(x, y).buffer(r, 5)


def slot(x, y, u, v, r):
    return LineString([(x, y), (u, v)]).buffer(r, 5)


def plate(shape, z, depth, material=silver, axes=np.eye(3), bevel=.22):
    shape = orient(shape)
    loops = [np.array(r.coords[:-1]) for r in [shape.exterior, *shape.interiors]]
    ends = np.uint32(np.cumsum([len(loop) for loop in loops]))
    outlines = []
    for loop in loops:
        edges = unit(np.roll(loop, -1, axis=0) - loop)
        normals = np.column_stack((edges[:, 1], -edges[:, 0], np.zeros(len(edges)))) @ axes.T
        bisectors = unit(normals + np.roll(normals, 1, axis=0))
        offsets = bisectors * (bevel / np.maximum(.4, np.sum(bisectors * normals, axis=1)))[:, None]
        center = np.column_stack((loop, np.full(len(loop), z))) @ axes.T
        outlines.append(center - offsets)
        for sign in (-1, 1):
            normal = axes[:, 2] * sign
            outer = center + normal * (depth / 2 - bevel)
            inner = center - offsets + normal * depth / 2
            strip(outer, inner, bisectors, np.tile(normal, (len(loop), 1)), material)
        for i, n in enumerate(normals):
            a, b = center[i], center[(i + 1) % len(loop)]
            d = axes[:, 2] * (depth / 2 - bevel)
            mesh([a-d, b-d, b+d, a+d], n, [0, 1, 2, 0, 2, 3], material)
    inset = np.vstack(outlines)
    triangles = mapbox_earcut.triangulate_float64((inset @ axes)[:, :2].copy(), ends)
    for sign in (-1, 1):
        normal = axes[:, 2] * sign
        mesh(inset + normal * depth / 2, normal, triangles, material)


def block(center, size, material, axes=np.eye(3)):
    corners = np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
                        [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]])
    p = (corners * size / 2) @ axes.T + center
    for ids in ([0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]):
        mesh(p[ids], corners[ids].mean(axis=0) @ axes.T, [0,1,2,0,2,3], material)


def lathe(center, profile, material, axes=np.eye(3), count=36):
    angles = np.arange(count) * tau / count
    radial = np.column_stack((np.cos(angles), np.sin(angles), np.zeros(count))) @ axes.T
    axis = axes[:, 2]
    for (r, h), (s, k) in zip(profile, profile[1:]):
        n = unit(radial * (k - h) + axis * (r - s))
        strip(center + radial * r + axis * h, center + radial * s + axis * k, n, n, material)


def pin(center, r, length, material, axes=np.eye(3), count=12):
    h = length / 2
    lathe(center, [(0,-h),(r,-h),(r,h),(0,h)], material, axes, count)


def screw(center, axes=np.eye(3), material=black, r=1.8):
    lathe(center, [(r,0),(r,.6),(r*.78,1.25),(0,1.25)], material, axes, 14)
    for a in (0, pi/2):
        block(center + axes[:, 2]*1.26, (r*1.25,.4,.05), (8,4), axes @ rotate(a+.3))


def wheel(rear):
    lathe((0,0,0), [(23,-11),(27,-11),(29,-10),(30.9,-7),(31.3,0),
          (30.9,7),(29,10),(27,11),(23,11),(23,-11)], rubber, count=72)
    for i in range(24):
        for lane in (-1, 0, 1):
            rot = rotate(tau*(i + .5*abs(lane))/24)
            rows = []
            for radius, w in [(29, 1), (32.35, 1), (32.9, .85)]:
                row = []
                for u, v in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                    z = lane*6.65 + v*w*3.14
                    x = w*2.93*u + (lane*v*1.7 if lane else -1.48*v)
                    row.append(rot @ [radius-.019*z*z-.13*abs(lane),x,z])
                rows.append(np.array(row))
            for bottom, top in zip(rows, rows[1:]):
                for k in range(4):
                    a,b,c,d = bottom[k-1],bottom[k],top[k],top[k-1]
                    mesh([a,b,c,d], unit(np.cross(b-a,d-a)), [0,1,2,0,2,3], (37,30))
            mesh(rows[-1], unit(rot @ [1,0,.22*lane]), [0,1,2,0,2,3], (40,28))
    lathe((0,0,0), [(21,-11.35),(24,-11.35),(24,11),(23.5,11.6),(21.6,11.6),
          (21,11),(21,9),(20.3,8.4),(20.3,-10),(21,-11.35)], nylon, count=64)
    spokes = 5 if rear else 10
    for i in range(spokes):
        w = 4.2 if rear else 1.5
        points = [(5,-w*1.45),(11,-w),(18,-w*.82),(21,-w*1.12),
                  (21,w*1.12),(18,w*.82),(11,w),(5,w*1.45)]
        plate(Polygon(points).buffer(.45, 2), 5.8, 6.2, nylon, rotate(i*tau/spokes+.25), .32)
    pin((0,0,-3),5.5,16,nylon, count=28)
    lathe((0,0,0), [(0,0),(8 if rear else 7,0),(8 if rear else 7,8),(6,9),
          (5,9.6),(4.4,9.6),(4.1,9),(4.1,7),(0,7)], nylon)
    if rear:
        pin((0,0,8),3.9,2.5,nylon)
        pin((0,0,9.3),.85,.2,chrome)
    else:
        screw(np.array([0,0,7.2]),r=3.35)


for sign in (-1, 1):
    for rear in (True, False):
        origin = np.array([sign*57, 48 if rear else -48, 33])
        frame = side @ np.diag([sign,1,sign])
        wheel(rear)
origin = np.zeros(3)
frame = np.eye(3)


def chassis():
    outline = [(17,-87),(17,-51),(23,-46),(23,-11),(34,4),(34,75)]
    deck = Polygon(outline + [(-x,y) for x,y in outline[::-1]]).buffer(1, 3)
    deck -= slot(-15,-42,15,-42,2.5)
    for x in (-16,-8,0,8,16):
        for y in (-30,1):
            deck -= slot(x,y,x,y+9,.8)
    for x in (-9,9):
        deck -= disc(x,-13,1.6)
    plate(deck, 44, 1.6)
    block((0,8,28),(41,74,25),black)
    for sign in (-1,1):
        plate(box(-39,18,-9,43).buffer(1) - slot(-35,22,-14,22,1.4), 23*sign,1.6,silver,side)
        plate(box(33,23,62,41).buffer(2.3),sign*22,32,ceramic,side)
        for y in (37,58):
            for z in (26,38):
                screw(np.array([sign*38,y,z]),side @ np.diag([1,1,sign]),chrome)
        plate(box(sign*20-8,25,sign*20+8,37).buffer(3.4),-72,20,chrome,front)
        plate(box(sign*20-8,25,sign*20+8,37).buffer(3.5),-84.5,5.2,nylon,front)
        pin((sign*20,88,31),3.2,4,ceramic,front)
        for d in (-7,7):
            block((sign*20+d,87.8,31),(2,2.3,4),chrome)
            block((sign*20+d,76,21.6),(3,5,.5),board)
        block((sign*21,41,43),(22,6,3),silver)
        plate(box(sign*21-4,-25,sign*21+4,29).buffer(1),16.4,1.2,silver)
        for y in (-21,26):
            screw(np.array([sign*21,y,15.8]),np.diag([1,1,-1]),chrome)
        pin((sign*39,48,33),3,20,chrome,side)
        pin((sign*36,-48,33),4,28,chrome,side)
        block((sign*33,-48,33),(9,15,18),black)
        pin((sign*32,-48,33),2.4,23,chrome)
        block((sign*16,-48,42),(34,10,2),silver)
        block((sign*16,-48,24),(34,10,2),silver)
        screw(np.array([sign*32,-48,43]))
        for y in (-78,-51):
            pin((sign*13,y,32),2.5,23,black,count=6)
            screw(np.array([sign*13,y,44.8]),material=chrome)
    plate(box(-16,-86,16,-44).buffer(1),20,1.5)
    block((0,-59,32),(23,28,22),ceramic)
    plate(box(-26,21,26,40).buffer(1.8),86.5,1.6,silver,front)
    plate(box(-26,21,26,40).buffer(1.8),89.5,1.6,board,front)
    plate(box(-25,21,25,40).buffer(1.8),91,1.5,silver,front)
    plate(box(-25,-111,25,-86).buffer(1.6)-box(-22,-110,22,-100),14,1.4)
    block((0,-103,12.6),(47,16,1.5),board)
    block((0,-86,18),(34,2,8),silver)
    for x in (-16,0,16):
        block((x,-105,9.4),(7,5,5),black)
        for offset in (-1.8,1.8):
            pin((x+offset,-105,6.5),1.45,2,chrome)
            pin((x+offset,-105,13.5),.95,.9,silver)
        for offset in (-4,4):
            block((x+offset,-104,13.7),(1.3,3,1),ceramic)
    for sign in (-1,1):
        screw(np.array([sign*21,-93,14.8]),r=1.55)
        screw(np.array([sign*23,-91.8,30]),front,r=2.3)
        center = (sign*12,-92,30)
        lathe(center, [(8.35,-.5),(8.35,1),(8,1.6),(8,11.5),(7.6,12),(6.75,12),
              (6.65,11.4),(6.65,7),(0,7)], chrome,front,48)
        pin((sign*12,-103,30),6.63,.4,(19,10),front,40)
        for a in (-.7,.7):
            for i in range(-7,8):
                block(np.array(center)+front @ rotate(a) @ [i*.85,0,11.25],
                      (.18,2*(44-(i*.85)**2)**.5,.1),(88,65),front @ rotate(a))
    plate(slot(-2,37.5,2,37.5,2.2),93,3,chrome,front)


def camera():
    pin((0,-76,46),7.3,2.3,black,count=30)
    pin((0,-76,50),5.6,6,nylon,count=28)
    plate(box(-13,-85,13,-63).buffer(1),54,1.6)
    plate(box(-84,55,-65,78).buffer(1),9,1.5,silver,side)
    block((0,-57,53),(24,12,16),ceramic)
    block((0,-63.1,54),(20,.5,11),black)
    block((0,-74,68),(17,22,24),ceramic)
    block((0,-85.2,65),(14,1,13),black)
    pin((13,-74,78),3.1,10,nylon,side)
    wall = Polygon([(-94,65),(-94,99),(-82,109),(-59,109),(-59,78),(-73,65)]).buffer(1.3)
    for y in (-78,-71,-64):
        wall -= disc(y,106,1.6)
    plate(wall,16,1.5,silver,side)
    plate(wall-slot(-90,86,-71,68,1.7)-slot(-80,88,-66,75,1.7),-16,1.5,silver,side)
    plate(slot(-84,68,-64,88,2.45),18.4,3,nylon,side)
    screw(np.array([20,-74,78]),side,chrome)
    roof = box(-15,-94,15,-72).buffer(1)
    for y in (-89,-79):
        roof -= slot(-11,y,11,y,1.6)
    for x in (-5,5):
        roof -= disc(x,-84,1.4)
    plate(roof,99,1.5)
    block((0,-94,83),(28,1.4,32),board)
    plate(box(-14.7,65,14.7,97).buffer(1.4)-box(-4.3,77,4.3,96)-slot(-9,85,-9,91,.9),
          95.6,1.6,silver,front)
    for x in (-9,9):
        for z in (82,94):
            screw(np.array([x,-96.4,z]),front,r=1.9)
    block((0,-96.4,91),(6.5,.8,9),(111,112))
    for x in range(-3,4):
        block((x,-96.9,91),(.28,.2,8),chrome)
    block((0,-97,82),(8.6,3.6,8.6),black)
    lathe((0,-98,82),[(3.8,0),(3.8,2),(3.45,2.35),(3,2.35),(3,2.6),(2.5,2.6),
          (2.5,2),(0,2)],black,front)
    lathe((0,-100,82),[(2.4,0),(2,.45),(1,.7),(0,.75)],(10,195),front)
    pin((-.85,-100.78,83),.42,.05,nylon,front)


def electronics():
    plate(box(-26,-2,26,79).buffer(2),72,1.6,board)
    plate(box(-26,-2,26,59).buffer(2),89,1.6,ceramic)
    for x in (-24.5,24.5):
        for y in (0,57):
            pin((x,y,67),2.7,44,black,count=6)
            screw(np.array([x,y,89.8]), material=chrome,r=2.5)
    for x in (-18,0,18):
        block((x,72,80),(15.5,19,14),silver)
        for z in ([80] if x==18 else [76.8,83.2]):
            block((x,81.6,z),(13,.4,5.2),black)
            block((x,82,z+1.1),(11,.45,1.7),board)
    for y in (7,24,40):
        block((25,y,75.5),(9,11,5),chrome)
        block((29.55,y,75.5),(.3,8,3),black)
    block((-24,28,80),(5,51,14),black)
    block((0,25,74),(16,16,2.4),chrome)
    rng = np.random.default_rng(142)
    for z in (73,90):
        for x in range(-19,22,5):
            for y in range(2,56,5):
                if rng.random()<.12 or (abs(x)<6 and abs(y-29)<6):
                    continue
                w,d = rng.uniform(1,4,2)
                x0,y0 = [x,y] + rng.uniform(-.75,.75,2)
                block((x0,y0,z+.6),(w,d,1.3),[black,board,chrome][rng.integers(3)])
                for sign in (-1,1):
                    block((x0+w/2*sign,y0,z+.6),(.5,d,1.42),silver)
                    block((x0+(w/2+.4)*sign,y0,z-.1),(.26,d+1,.3),board)
    block((1,29,92),(9,9,3),board)
    block((23,13,91),(10,6,3),chrome)
    for x in (-15,15):
        block((x,59,93),(11,5,7),nylon)
        for y in (43,51):
            for row in range(3):
                block((x,y+2.54*row,91),(16,2.5,2.7),[black,board,chrome][row])
                for k in range(6):
                    block((x+(k-2.5)*2.54,y+2.54*row,95),(.65,.65,7),chrome)
        block((x,46,98),(8,8,12),black)
    block((-24,23,93),(4,17,6),nylon)
    block((10,0,93),(10,6,6),nylon)


def path(points, count):
    spline = CubicSpline(np.arange(len(points)), points)
    return spline(np.linspace(0,len(points)-1,count))


def cable(points, r, material, width=None):
    tangent = unit(np.gradient(points,axis=0))
    normal = unit(np.cross(tangent, [1,0,0]))
    across = np.cross(normal,tangent)
    angles = np.arange(10)*tau/10
    offsets = np.cos(angles)[:,None]*normal[:,None,:] + np.sin(angles)[:,None]*across[:,None,:]
    if width:
        offsets = np.array([normal, normal, -normal, -normal]).transpose(1,0,2)
    rings = points[:,None,:]+r*offsets
    if width:
        rings += across[:,None,:]*np.array([-1,1,1,-1])[:,None]*width/2
    for i in range(len(points)-1):
        strip(rings[i],rings[i+1],offsets[i],offsets[i+1],material)


def harness():
    cable(path([(0,-93,89),(1,-82,91),(2,-66,84),(3,-43,74),(2,-23,75),
                (1,-4,80),(0,5,75)],60),.32,ceramic,16)
    for x in (-6,-3,3,6):
        cable(path([(x,-92,88),(x+1,-82,91.4),(x+2,-66,84.4),(x+3,-43,74.4),
                    (x+2,-23,75.4),(x+1,-4,80.4),(x,5,75)],48),.16,board)
    for sign in (-1,1):
        for i, material in enumerate([black,(92,30), (171,29)]):
            cable(path([(sign*(7+i),-48,40),(sign*(9+i),-42,62),(sign*3+i,-39,83),
                        (sign*3+i,-30,95),(sign*2+i,-15,104),(sign*2+i,7,111),
                        (sign*3+i,29,113),(sign*7+i,41,112),(sign*14+i,46,104)],50),.92,material)
        for i, material in enumerate([black,(74,66)]):
            cable(path([(sign*15+i*2,58,96),(sign*24+i*2,74,99),(sign*33+i*2,88,88),
                        (sign*36+i*2,92,63),(sign*33+i*2,90,48),(sign*(13+14*i),88,31)],56),.95,material)
            cable(path([(sign*6+i*2,-87,18),(sign*8+i*2,-79,22),(sign*10+i*2,-65,37),
                        (sign*7+i*2,-46,62),(sign*4+i*2,-39,83)],44),.85,material)
            cable(path([(sign*9,-58,55),(sign*12+i*2,-50,55),(sign*11+i*2,-44,68),
                        (sign*4+i*2,-38,84)],36),.86,material)
            cable(path([(sign*19+i*2,12,72),(sign*17+i*2,-4,64),(sign*13+i*2,-28,62),
                        (sign*15+i*2,-41,43),(sign*14,-38,32)],36),1,material)
    for i in range(4):
        cable(path([(8+i*1.6,-1,93),(11+i*1.6,-14,86),(14+i*1.6,-20,72),
                    (6+i*1.6,-13,58),(5+i*1.6,-27,51),(6+i*1.6,-43,38)],36),.9,black)
    spine = path([(1,-39,83),(1,-30,95),(1,-15,104),(1,7,111),(1,29,113),(1,41,112)],180)
    tangents = unit(np.gradient(spine,axis=0))
    normals = np.cross(tangents,[1,0,0])
    distance = np.cumsum(np.linalg.norm(np.gradient(spine,axis=0),axis=1))
    angles = distance*tau/9
    radial = normals * np.cos(angles[:,None])+[1,0,0]*np.sin(angles[:,None])
    band = spine+radial*5.45
    left,right = band-3.92*tangents,band+3.92*tangents
    for i in range(len(spine)-1):
        mesh([left[i],right[i],right[i+1],left[i+1]],
             radial[[i,i,i+1,i+1]], [0,1,2,0,2,3],nylon)
        for edge in (left,right):
            a,b = edge[i], edge[i+1]
            mesh([a,b,b-radial[i+1]*.6,a-radial[i]*.6],tangents[i], [0,1,2,0,2,3],ceramic)


def subdivide(data, triangles):
    complete = []
    while len(triangles):
        points = data[triangles,:3]
        lengths = np.linalg.norm(points-np.roll(points,-1,axis=1),axis=2)
        mask = lengths.max(axis=1)>6
        complete.append(triangles[~mask])
        corners = np.argmax(lengths[mask],axis=1)
        ids = (corners[:,None]+np.arange(3))%3
        a,b,c = np.take_along_axis(triangles[mask],ids,axis=1).T
        mid = np.arange(len(a))+len(data)
        extra = (data[a]+data[b])/2
        extra[:,3:6] = unit(extra[:,3:6])
        data = np.vstack((data,extra))
        triangles = np.vstack((np.column_stack((a,mid,c)), np.column_stack((mid,b,c))))
    return data, np.vstack(complete)


def export():
    data, triangles = subdivide(np.float32(np.vstack(vertices)),np.vstack(faces))
    data, first, reverse = np.unique(data, axis=0, return_index=True, return_inverse=True)
    order = first.argsort()
    data = data[order]
    triangles = np.int32(order.argsort()[reverse.reshape(-1)[triangles]])
    p, n = data[:,:3].copy(),data[:,3:6].copy()
    print(len(p), 'vertices,',len(triangles), 'triangles',flush=True)
    scene = rtcore_scene.EmbreeScene()
    model = TriangleMesh(scene,p,triangles)
    ao = np.zeros(len(p))
    samples = 128
    for i in range(samples):
        z = (i+.5)*2/samples-1
        a = i*2.399963
        r = (1-z*z)**.5
        rays = unit(n + np.float32([cos(a)*r,sin(a)*r,z]))
        dist = scene.run(p+n*.045, rays, query='DISTANCE')
        ao += 1 - np.exp(-dist/16)
    packed = np.zeros((len(p),16),dtype=np.uint8)
    packed[:,:6] = np.int16(np.rint((p-[0,0,55])*200)).view(np.uint8)
    packed[:,8:11] = np.int8(np.rint(n*127))
    packed[:,12:14] = data[:,6:8]
    packed[:,14] = np.rint(255*(.18+.82*ao/samples))
    destination = Path(__file__).resolve().parents[1]/'assets'/'picar.mesh.zlib'
    raw = struct.pack('<II',len(p),triangles.size) + packed.tobytes()+triangles.tobytes()
    destination.write_bytes(zlib.compress(raw, 9))


chassis()
camera()
electronics()
harness()
export()
