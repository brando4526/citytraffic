import bpy
from math import cos, pi, sin
from mathutils import Vector


def contour(z, w, bottom, top, radius, x=0, steps=4):
    r = min(radius, w * .99, (top - bottom) * .49)
    ring = []
    for q, (cx, cy) in enumerate(((w-r, top-r), (r-w, top-r),
                                   (r-w, bottom+r), (w-r, bottom+r))):
        for j in range(steps + 1):
            a = (q + j/steps) * pi/2
            ring.append((x + cx + r*cos(a), cy + r*sin(a), z))
    return ring


# Model in road coordinates: X across, Y up, +Z toward the viewer.
class Model:
    def __init__(self, name):
        self.name = name
        self.vertices = []
        self.faces = []
        self.surfaces = []
        self.axles = []
        self.seats = []

    def loft(self, material, rings, smooth=True):
        base = len(self.vertices)
        n = len(rings[0])
        for ring in rings:
            self.vertices.extend((x, -z, y) for x, y, z in ring)
        self.faces.append(tuple(reversed(range(base, base + n))))
        self.surfaces.append((material, False))
        for i in range(len(rings) - 1):
            for j in range(n):
                a = base + i * n + j
                b = base + i * n + (j + 1) % n
                self.faces.append((a, b, b + n, a + n))
                self.surfaces.append((material, smooth))
        last = base + n * (len(rings) - 1)
        self.faces.append(tuple(range(last, last + n)))
        self.surfaces.append((material, False))

    def shell(self, material, profile, x=0, steps=4):
        self.loft(material, [contour(*section, x, steps) for section in profile])

    def box(self, material, x, y, z, w, h, d, r=0):
        if r:
            r = min(r, w*.48, h*.48, d*.48)
            profile = []
            for sign, angles in ((-1, [1.5, .8, 0]), (1, [0, .8, 1.5])):
                for a in angles:
                    k = r*(1-cos(a))
                    profile.append((z+sign*(d/2-r+r*sin(a)), w/2-k, y-h/2+k, y+h/2-k, r-k))
            self.shell(material, profile, x, 2)
        else:
            self.loft(material, [[(x+u*w/2, y+v*h/2, z+t*d/2)
                                  for u, v in ((1,1), (-1,1), (-1,-1), (1,-1))]
                                 for t in (-1, 1)], False)

    def line(self, material, points, r, steps=6):
        rings = []
        path = list(map(Vector, points))
        axis = Vector((0, 1, 0))
        for i, p in enumerate(path):
            t = (path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
            if abs(t.dot(axis)) > .98:
                axis = Vector((1, 0, 0))
            side = t.cross(axis).normalized()
            axis = side.cross(t)
            rings.append([p+r*(axis*cos(j*2*pi/steps)+side*sin(j*2*pi/steps)) for j in range(steps)])
        self.loft(material, rings)

    def wheel(self, x, r, sign, spokes):
        def lathe(material, profile):
            self.loft(material, [[(sign*(x+u*r), v*r*cos(a*pi/14), sign*v*r*sin(a*pi/14))
                                  for a in range(28)] for u, v in profile])
        lathe('Tire', [(-.66,.92), (-.56,1), (-.11,1), (-.02,.96), (0,.88), (0,.7)])
        lathe('Chrome', [(-.02,.73), (.025,.73), (.042,.68)])
        lathe('Trim', [(.04,.645), (.05,.64)])
        lathe('Chrome', [(.046,.23), (.08,.2)])
        for j in range(spokes):
            a = 2*pi*j/spokes
            self.line('Alloy', [(sign*(x+.06*r), cos(a+b)*k*r, sin(a+b)*k*r)
                                for b, k in ((0,.16), (.19,.61))], .39*r/spokes, 5)

    def add_axles(self, x, radius, offsets, spokes=5):
        axle = Model(self.name + 'Axle')
        for sign in (-1, 1):
            axle.wheel(x, radius, sign, spokes)
        for z in offsets:
            self.axles.append((axle, (0, -z, radius)))

    def build(self, scene, materials):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        slots = {}
        for poly, (name, smooth) in zip(mesh.polygons, self.surfaces):
            if name not in slots:
                if name not in materials:
                    materials[name] = bpy.data.materials.new('Fleet_' + name)
                slots[name] = len(mesh.materials)
                mesh.materials.append(materials[name])
            poly.material_index = slots[name]
            poly.use_smooth = smooth
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        if self.seats:
            obj['seats'] = self.seats
        scene.collection.objects.link(obj)
        return obj


def bodywork(m, profile):
    # Drop the top of the body into a footwell between the two wheel arches.
    rings = []
    for z,w,b,t,r in profile:
        ring = contour(z,w,b,t,r)
        floor = .342 if -1.31 <= z <= 1.04 else t
        edge = .96*(w-r)
        ring[5:5] = [(edge,floor,z),(-edge,floor,z)]
        rings.append(ring)
    m.loft('Paint',rings)


def saloon_cabin(m, rows=(.096,-.837), mirror_height=1.45):
    m.box('Trim',0,.376,-.106,1.65,.054,2.39)
    m.box('Seat',0,.735,-1.367,1.585,.356,.264,.057)
    for z in rows:
        for x in (.435,-.435):
            m.seats.extend((x,.547,z))
            m.box('Leather',x,.484,z,.55,.126,.511,.05)
            m.shell('Leather',[(z-.25,.22,.56,1.112,.055),(z-.176,.266,.504,1.137,.088),
                               (z-.102,.247,.53,1.066,.075)], x, 2)
            m.box('Seat',x,.817,z-.248,.412,.518,.048)
            m.box('Alloy',x,1.137,z-.181,.138,.103,.029)
            m.box('Leather',x,1.22,z-.186,.286,.196,.139,.061)
            m.box('Seat',x,1.094,z-.12,.326,.016,.034)
    for s in (-1,1):
        m.box('Trim',s*.813,.639,-.106,.086,.475,2.378)
        m.box('Leather',s*.778,.77,-.109,.063,.132,2.29)
        m.box('Alloy',s*.747,.806,-.109,.012,.015,2.22)
    m.box('Seat',0,.627,.168,.257,.452,1.105,.064)
    m.box('Leather',0,.873,-.087,.235,.078,.404,.034)
    m.box('Trim',0,.766,.962,1.646,.307,.493,.071)
    m.box('Alloy',0,.829,.713,1.462,.023,.034)
    m.box('Seat',.435,.923,.783,.477,.119,.224,.055)
    for x in (0,.435):
        m.box('Trim',x,.905,.659,.346,.175,.048,.021)
        m.box('Display',x,.912,.633,.29,.109,.009)
        m.box('Interior',x-.059,.924,.627,.125,.013,.006)
    m.line('Trim',[(.435,.738,.772),(.435,.846,.487)],.034)
    m.line('Trim',[(.435+.169*cos(i*pi/10),.846+.152*sin(i*pi/10),
                    .487+.074*sin(i*pi/10)) for i in range(21)],.019)
    m.box('Alloy',.435,.846,.487,.312,.032,.026)
    m.box('Seat',.435,.846,.487,.133,.092,.055,.023)
    m.line('Trim',[(0,mirror_height,.35),(0,mirror_height-.122,.455)],.014)
    m.box('Trim',0,mirror_height-.123,.455,.254,.073,.046,.019)


def saloon():
    m = Model('Saloon')
    offsets = (-1.565, 1.57)
    m.add_axles(1.039, .39, offsets)
    profile = [
        (-2.48,.65,.37,.77,.16), (-2.43,.84,.24,.87,.18), (-2.26,.964,.175,.91,.16),
        (-1.93,1.004,.15,.93,.17), (-1.52,1.02,.15,.94,.16), (-1.31,1.012,.15,.93,.15),
        (-.95,.997,.14,.907,.13), (-.3,.99,.14,.889,.12), (.57,.994,.14,.87,.125),
        (1.04,1.003,.14,.863,.134), (1.28,1.008,.14,.86,.14),
        (1.61,1.017,.14,.83,.16), (2.08,.993,.15,.756,.19), (2.32,.93,.18,.68,.19),
        (2.45,.78,.225,.625,.154), (2.49,.585,.26,.58,.13)]
    bodywork(m,profile)
    saloon_cabin(m)
    m.box('Trim', 0,.16,0,1.96,.093,4.38,.045)
    m.shell('CarGlass', [
        (-2.215,.66,.838,.931,.04), (-1.99,.842,.83,1.01,.086),
        (-1.48,.906,.847,1.274,.21), (-1.085,.902,.84,1.429,.29),
        (-.7,.91,.834,1.501,.283), (-.26,.917,.816,1.521,.28),
        (.18,.92,.8,1.505,.286), (.48,.921,.808,1.44,.24),
        (.84,.921,.795,1.264,.2), (1.23,.9,.787,1.01,.14), (1.49,.808,.775,.859,.04)], steps=7)
    m.box('Intake', 0,.316,2.468,1.08,.15,.071,.032)
    m.box('Alloy', 0,.314,2.504,.314,.048,.012)
    m.box('Trim', 0,.207,2.311,1.566,.074,.276,.034)
    m.box('Trim', 0,.284,-2.429,1.47,.13,.048,.02)
    m.box('Plate', 0,.55,-2.488,.42,.115,.014)
    m.box('Chrome', 0,.594,2.47,.102,.023,.03)
    m.line('Trim', [(-.866,.87,1.365),(-.666,.864,1.43),(0,.865,1.47),
                    (.666,.864,1.43),(.866,.87,1.365)],.016)
    m.line('Trim', [(-.735,1.437,.443),(-.6,1.46,.42),(0,1.466,.393),
                    (.6,1.46,.42),(.735,1.437,.443)],.028)
    m.line('Trim', [(-.732,1.417,-1.06),(-.55,1.454,-.99),(0,1.464,-.93),
                    (.55,1.454,-.99),(.732,1.417,-1.06)],.029)
    m.line('Ruby', [(-.71,.724,-2.465), (0,.707,-2.495), (.71,.724,-2.465)], .013)
    for s in (-1, 1):
        def strip(mat, points, r):
            m.line(mat, [(s*x,y,z) for x,y,z in points], r)
        rail = [(.797,.92,-2.095), (.813,1.038,-1.83), (.778,1.249,-1.455),
                (.717,1.405,-1.044), (.682,1.491,-.657), (.682,1.51,-.244),
                (.693,1.49,.178), (.718,1.417,.474), (.772,1.241,.834),
                (.859,1.001,1.22), (.89,.864,1.346)]
        strip('Paint', rail, .046)
        strip('Chrome', [(x+.046,y,z) for x,y,z in rail], .012)
        strip('Chrome', [(x-.044,y+.026,z) for x,y,z in rail[1:10]], .014)
        strip('Paint', [(.837,.951,-1.91),(.782,1.177,-1.569),(.733,1.37,-1.186),
                        (.701,1.45,-.89)], .066)
        strip('Seam', [(.868,.833,1.359),(.801,.8,1.76),(.764,.745,2.067),
                       (.724,.689,2.273)],.008)
        strip('Chrome', [(.84,.91,-1.95), (.914,.924,-1.2), (.929,.886,-.25),
                         (.935,.86,.61), (.91,.828,1.27)], .017)
        for z in (-1.17, -.22):
            strip('Trim', [(.92,.86,z), (.91,1.19,z), (.84,1.35,z-.04), (.699,1.454,z-.06)], .032)
        for z in (-.37,.77):
            m.box('Chrome', s*.998,.728,z-.25,.015,.034,.186)
            strip('Seam', [(.977,.837,z), (1.003,.672,z), (1.003,.329,z-.048)], .009)
        strip('Trim', [(.88,.907,.817), (1.068,.965,.737)], .027)
        m.box('Paint', s*1.124,.996,.716,.224,.099,.158,.046)
        m.box('Chrome', s*1.124,.996,.639,.176,.078,.026,.012)
        strip('Chrome', [(.992,.213,-1.09), (.992,.208,.85), (.997,.234,1.1)], .014)
        lamp = [(.322,.52,2.492), (.56,.544,2.473), (.742,.581,2.412),
                (.874,.623,2.282), (.94,.666,2.091)]
        strip('Trim', lamp, .052)
        strip('LED', [(x+.01,y+.021,z+.042) for x,y,z in lamp], .018)
        strip('LED', [(.791,.396,2.459), (.851,.447,2.415)], .015)
        strip('Tail', [(.385,.727,-2.501), (.681,.744,-2.486), (.819,.769,-2.412),
                       (.924,.788,-2.262)], .024)
        strip('Trim', [(.276,.35,-2.455),(.694,.334,-2.431),(.822,.392,-2.328)],.019)
        for z in offsets:
            strip('Trim', [(1.029,.387+.403*sin(i*pi/16),z+.403*cos(i*pi/16))
                           for i in range(17)], .021)
    return m


def touring(suv):
    m = Model('Crossover' if suv else 'Hatch')
    if suv:
        rear, front, width, radius = -2.55,2.56,1.065,.436
        sill, roof, brow = 1.025,1.817,.943
        offsets = (-1.61,1.57)
    else:
        rear, front, width, radius = -1.978,2.073,.968,.339
        sill, roof, brow = .918,1.608,.766
        offsets = (-1.312,1.294)
    m.add_axles(width+.025,radius,offsets,spokes=6 if suv else 8)
    bodywork(m, [
        (rear,width-.161,.314,sill-.056,.092),(rear+.094,width-.033,.207,sill,.115),
        (rear+.29,width,.166,sill,.116),(-1.425,width,.169,sill,.104),
        (-1.31,width,.166,sill,.109),(-.38,width-.014,.166,sill-.022,.107),
        (1.04,width,.166,sill-.034,.109),(1.203,width,.166,sill-.039,.105),
        (front-.456,width,.17,brow+.051,.128),(front-.125,width-.024,.193,brow,.132),
        (front,width-.165,.256,brow-.072,.116)])
    saloon_cabin(m,mirror_height=roof-.05)
    start = rear+(.56 if suv else .419)
    edge = width-.19
    m.shell('CarGlass', [
        (rear+.057,width-.166,sill-.102,sill+.072,.064),
        (start-.184,width-.082,sill-.092,roof-.112,.139),
        (start,width-.06,sill-.092,roof,.174),
        (-.6,width-.058,sill-.095,roof+.018,.182),
        (.332,width-.058,sill-.111,roof-.021,.169),
        (.68,width-.057,sill-.103,roof-.227,.166),
        (1.273,width-.109,sill-.158,sill-.011,.07)],steps=6)
    m.shell('Paint' if suv else 'Trim', [
        (start-.124,edge-.039,roof-.068,roof+.015,.04),
        (start+.211,edge,roof-.042,roof+.077,.056),
        (-.511,edge+.016,roof-.031,roof+.083,.056),
        (.368,edge-.01,roof-.069,roof+.016,.041)])
    m.box('Trim',0,roof-.015,start-.158,edge*2,.068,.328,.032)
    m.box('Tail',0,roof-.052,start-.319,.724,.023,.034)
    m.box('Plate',0,.525,rear-.007,.428,.123,.016)
    m.box('Trim',0,.26,rear+.036,1.702,.164,.172,.056)
    m.box('Intake',0,.392,front-.016,1.53,.222,.089,.041)
    m.box('Alloy',0,.319,front+.031,1.258,.023,.018)
    if suv:
        m.box('Trim',0,roof+.079,-.655,1.314,.024,1.385,.011)
        m.box('Trim',0,.721,front,1.613,.244,.058,.027)
        m.box('LED',0,.791,front+.035,1.462,.023,.016)
        m.box('Ruby',0,.866,rear-.016,1.646,.045,.035)
    for s in (-1,1):
        def strip(mat, points, r):
            m.line(mat,[(s*x,y,z) for x,y,z in points],r)
        strip('Paint',[(width-.122,sill,rear+.052),(edge+.047,roof-.117,start-.177),
                       (edge,roof-.023,start),(edge,roof+.008,-.48),(edge,roof-.035,.339),
                       (width-.135,roof-.255,.732),(width-.092,sill-.032,1.248)],.057)
        strip('Chrome',[(width-.042,sill,rear+.251),(width-.045,sill,-.491),
                        (width-.052,sill-.039,1.212)],.015)
        for z in (-1.222,-.224):
            strip('Trim',[(width-.053,sill-.024,z),(width-.056,roof-.185,z),
                          (edge,roof-.008,z-.065)],.041)
        for z in (-.38,.796):
            m.box('Chrome',s*(width+.002),sill-.169,z-.45,.032,.036,.179)
            strip('Seam',[(width-.016,sill-.084,z),(width-.002,.653,z),
                          (width-.003,.271,z-.027)],.009)
        m.box('Trim',s*width,.236,0,.058,.135,2.02,.025)
        strip('Trim',[(width-.104,sill+.035,.924),(width+.109,sill+.117,.788)],.031)
        m.box('Trim',s*(width+.118),sill+.119,.781,.215,.125,.173,.051)
        for z in offsets:
            strip('Trim',[(width+.008,radius+(radius+.016)*sin(i*pi/14),
                           z+(radius+.016)*cos(i*pi/14)) for i in range(15)],.041 if suv else .021)
        if suv:
            strip('Alloy',[(.756,roof+.031,start+.014),(.756,roof+.136,start+.22),
                           (.756,roof+.136,-.131),(.756,roof+.045,.231)],.036)
            m.box('Trim',s*.854,.61,front-.099,.212,.326,.167,.062)
            strip('LED',[(.68,.79,front+.04),(.864,.79,front-.012),
                         (.893,.729,front-.009),(.893,.504,front-.009)],.028)
            strip('Tail',[(.52,.866,rear-.027),(.875,.858,rear-.025),
                          (.959,.829,rear+.036),(.972,.632,rear+.037)],.038)
        else:
            m.box('Trim',s*.654,.587,front-.022,.321,.25,.134,.066)
            m.line('LED',[(s*.654+.119*cos(i*pi/10),.588+.086*sin(i*pi/10),
                           front+.049) for i in range(21)],.022)
            strip('Tail',[(.57,.707,rear-.018),(.796,.704,rear-.02),
                          (.841,.821,rear-.007),(.84,1.14,rear+.087)],.036)
    return m


def coupe():
    m = Model('Coupe')
    offsets = (-1.443,1.482)
    m.add_axles(1.073,.376,offsets,spokes=10)
    bodywork(m, [
        (-2.324,.801,.241,.766,.101),(-2.226,1.006,.167,.819,.126),
        (-1.517,1.054,.126,.937,.133),(-1.31,1.052,.12,.922,.124),
        (-.361,.985,.117,.849,.109),(.639,.979,.119,.827,.099),
        (1.04,1.011,.116,.824,.117),(1.34,1.048,.119,.813,.121),
        (1.746,1.044,.126,.756,.143),(2.119,.988,.151,.577,.129),
        (2.385,.788,.162,.461,.096),(2.445,.477,.204,.375,.073)])
    saloon_cabin(m,rows=(.096,),mirror_height=1.421)
    m.box('Trim',0,.723,-.81,1.492,.613,1.031,.083)
    m.shell('CarGlass', [
        (-1.683,.624,.854,.961,.052),(-1.046,.815,.818,1.247,.151),
        (-.473,.852,.791,1.449,.193),(-.09,.861,.785,1.472,.198),
        (.379,.873,.772,1.423,.181),(.903,.894,.757,1.15,.154),
        (1.397,.827,.738,.824,.041)],steps=6)
    m.box('Trim',0,.513,-2.314,1.721,.328,.076,.034)
    m.box('Plate',0,.487,-2.359,.374,.105,.021)
    m.box('Paint',0,.837,-2.263,1.916,.068,.154,.032)
    m.box('Intake',0,.265,2.412,1.11,.122,.092,.043)
    m.box('Trim',0,.148,2.234,1.725,.044,.333,.019)
    for i in range(5):
        m.box('Trim',0,1.009+i*.066,-1.547+i*.148,1.325,.031,.102)
    for s in (-1,1):
        def strip(mat, points, r):
            m.line(mat,[(s*x,y,z) for x,y,z in points],r)
        strip('Paint',[(.801,.91,-1.763),(.731,1.236,-1.045),(.688,1.431,-.464),
                       (.679,1.455,-.081),(.696,1.408,.383),(.799,1.134,.911),
                       (.864,.818,1.329)],.046)
        strip('Trim',[(.867,.85,-.376),(.851,1.249,-.403),(.693,1.431,-.442)],.035)
        strip('Trim',[(.889,.861,.827),(1.064,.908,.71)],.024)
        m.box('Paint',s*1.108,.932,.697,.204,.086,.151,.041)
        m.box('Chrome',s*.996,.698,-.391,.023,.035,.212)
        strip('Seam',[(.989,.813,-.526),(1.017,.592,-.724),(1.011,.255,-.681)],.012)
        strip('Intake',[(1.028,.578,-.878),(1.008,.319,-.669),(.994,.229,.37)],.056)
        strip('Seam',[(.71,.823,1.201),(.635,.767,1.747),(.46,.524,2.254)],.011)
        for z in offsets:
            strip('Trim',[(1.058,.376+.39*sin(i*pi/14),z+.39*cos(i*pi/14))
                          for i in range(15)],.018)
        for y in (.371,.455):
            strip('LED',[(.493,y,2.431),(.775,y+.067,2.349),(.928,y+.168,2.12)],.018)
        for x in (.513,.755):
            m.line('Tail',[(s*x+.094*cos(i*pi/9),.557+.078*sin(i*pi/9),
                            -2.36) for i in range(19)],.021)
        m.box('Alloy',s*.712,.27,-2.327,.27,.09,.087,.039)
    return m


def rider(driver=False):
    m = Model('Driver' if driver else 'Rider')
    # Origin on the seat cushion; the rider faces +Z.
    m.loft('Jacket', [[(w*cos(a*pi/5), y, z-d*sin(a*pi/5)) for a in range(10)]
                      for y, w, d, z in ((0,.16,.13,0),(.37,.19,.119,-.027),
                                         (.5,.18,.104,-.047),(.566,.092,.081,-.04))])
    def head(material, profile):
        m.loft(material, [[(w*cos(a*pi/6), y, z-d*sin(a*pi/6)) for a in range(12)]
                          for y, w, d, z in profile])
    head('Skin', [(.537,.056,.065,-.02),(.619,.052,.057,-.011),
                  (.632,.055,.071,.026),(.693,.086,.098,.013),
                  (.763,.089,.1,.007),(.821,.073,.079,-.004)])
    head('Trim', [(.668,.069,.047,-.054),(.746,.095,.078,-.028),
                  (.785,.094,.108,.003),(.837,.071,.083,-.009),(.855,.034,.042,-.013)])
    m.box('Skin',0,.703,.113,.032,.043,.029)
    for s in (-1,1):
        m.box('Trim',s*.037,.735,.101,.039,.009,.012)
        m.box('Skin',s*.088,.712,-.002,.019,.047,.023)
        elbow = (s*.218,.229,.125) if driver else (s*.19,.182,.033)
        hand = (s*.179,.333,.392) if driver else (s*.102,.139,.306)
        m.line('Jacket',[(s*.156,.468,-.038),elbow,(hand[0],hand[1],hand[2]-.044)],.061)
        m.box('Skin',*hand,.083,.079,.103)
        m.line('Seat',[(s*.089,.068,.01),(s*.104,.04,.39),(s*.11,-.347,.425)],.087)
    return m


def cabin(m):
    def seat(x, z):
        m.box('Seat',x,1.286,z,.442,.102,.413)
        m.box('Upholstery',x,1.569,z-.193,.435,.622,.099,.04)
        m.box('Seat',x,1.853,z-.197,.37,.09,.087)
        m.box('Rail',x,1.896,z-.197,.269,.027,.031)
        m.seats.extend((x,1.337,z))

    # Driver, instrument binnacle and tilted steering wheel.
    seat(.725,4.84)
    m.box('Trim',0,1.372,5.52,2.504,.29,.457,.079)
    m.box('Seat',.718,1.541,5.41,.744,.204,.267,.077)
    m.box('Interior',.718,1.591,5.273,.347,.028,.012)
    m.line('Trim',[(.725,1.331,5.51),(.725,1.687,5.235)],.043)
    m.line('Trim',[(.725+.194*cos(i*pi/8),1.687+.123*sin(i*pi/8),
                    5.235+.149*sin(i*pi/8)) for i in range(17)],.021)
    m.box('Seat',0,1.99,-5.674,2.58,1.504,.092)
    m.box('Lining',0,2.928,-5.672,2.591,.403,.091)
    for s in (-1,1):
        m.box('Seat',s*.782,1.059,-.288,.346,.36,10.46)
        m.box('Lining',s*1.203,2.901,0,.281,.315,11.36,.071)
        m.box('Interior',s*.99,2.949,0,.121,.083,11.21)
        m.box('Interior',s*1.327,2.734,0,.032,.035,11.19)
        m.box('Rail',s*.55,2.587,-.21,.048,.048,10.47)
        for z in (-5.21,-3.63,-2.77,-1.91,-1.05,.223,1.08,1.94,2.8,3.66):
            if s == -1 and z in (-1.05,3.66):
                continue
            seat(s*1.021,z)
            seat(s*.552,z)
        for z in (-5.378,-3.856,-2.12,.027,1.74,3.465):
            m.line('Rail',[(s*.319,1.281,z),(s*.319,2.386,z),
                           (s*.55,2.587,z),(s*.55,3.044,z)],.022)
        for i in range(9):
            z = i*1.04-4.31
            m.box('Trim',s*.55,2.487,z,.022,.21,.032)
            m.box('Rail',s*.55,2.373,z,.034,.044,.146)


def express():
    m = Model('Express')
    m.add_axles(1.409, .521, (3.167, -2.502, -3.568))
    m.box('Coach',0,.57,0,2.73,.641,11.61,.102)
    m.box('Coach', 0,3.187,0,2.73,.335,11.61,.154)
    m.box('Lining',0,3.008,0,2.633,.064,11.443)
    m.box('Seat',0,.89,0,2.663,.029,11.489)
    m.box('Trim', 0,.316,0,2.714,.22,11.56,.103)
    m.box('BusGlass',0,2.144,0,2.76,1.892,11.722,.163)
    m.box('Trim',0,1.233,5.798,2.465,.297,.145,.055)
    cabin(m)
    m.box('Trim', 0,2.862,5.839,2.22,.471,.074,.031)
    m.box('Trim', 0,1.176,5.86,2.29,.126,.042,.017)
    m.box('Chrome', 0,.844,5.818,2.21,.035,.02)
    m.box('Trim', 0,.317,5.792,2.15,.046,.041)
    m.box('Chrome', 0,.699,5.82,.149,.066,.019)
    m.box('Trim', 0,1.058,-5.797,1.92,.47,.053)
    for y in range(5):
        m.box('Seam', 0,.92+y*.069,-5.831,1.887,.018,.023)
    for s in (-1,1):
        m.box('Coach',s*1.323,1.055,0,.084,.55,11.541)
        m.box('Coach',0,1.055,s*5.72,2.708,.55,.17,.06)
        m.box('Plate',0,.466,s*5.826,.476,.144,.015)
        m.box('Trim',s*.946,.672,5.805,.586,.165,.076,.036)
        m.line('LED', [(s*.682,.66,5.849), (s*1.079,.686,5.849), (s*1.207,.768,5.813)], .033)
        m.box('Tail',s*1.148,.821,-5.794,.082,.503,.09,.038)
        m.box('LED',s*1.258,3.22,0,.041,.035,11.18)
        m.box('Chrome',s*1.14,3.354,0,.052,.038,11.13)
        m.box('Chrome',s*1.342,3.128,0,.027,.048,11.21)
        m.box('Cobalt',s*1.366,1.158,0,.026,.211,11.21)
        m.box('Trim',s*1.371,1.287,0,.022,.07,11.226)
        m.box('Trim',s*1.374,3.062,0,.044,.147,11.395)
        m.box('Trim',s*1.374,1.326,0,.044,.123,11.395)
        for z in (-5.629,5.629):
            m.box('Trim',s*1.351,2.19,z,.088,1.79,.156)
        for j in range(10):
            z = j*1.102-4.93
            m.box('Trim',s*1.384,2.231,z,.022,1.792,.069)
            m.box('Alloy',s*1.393,2.791,z,.016,.023,1.102)
            m.box('Seam',s*1.394,2.13,z,.017,1.53,.021)
        m.line('Trim', [(s*1.19,2.654,5.5),(s*1.564,2.686,5.491),(s*1.589,2.481,5.62)], .036)
        m.box('Trim',s*1.574,2.287,5.654,.163,.427,.242,.065)
        m.line('Trim', [(s*.2,1.082,5.894),(s*.67,1.256,5.896),(s*.97,1.992,5.894)],.024)
        m.line('Alloy', [(s*.34,1.129,5.913),(s*.593,1.222,5.91)],.009)
        m.line('Trim', [(s*1.131,1.14,5.871),(s*1.131,2.918,5.853)],.039)
        for j in range(3):
            m.box('Chrome',s*1.371,.82,-2.3+j*2.15,.014,.021,2.12)
        for z in (-5.02,1.35,5.16):
            m.box('Amber',s*1.374,.531,z,.025,.061,.137)
    for z in (-4.38,-1.073,4.437):
        m.box('Trim',-1.381,.822,z,.049,1.011,1.102)
        m.box('Trim',-1.388,2.173,z,.032,1.728,.052)
        for t in (-1, 1):
            m.box('Chrome',-1.416,1.135,z+t*.27,.008,.031,.469)
            m.box('Rail',-1.284,1.838,z+t*.475,.039,1.047,.042)
    for z, d in ((2.988,2.33),(-2.683,3.29)):
        m.box('Coach',0,3.403,z,1.921,.238,d,.089)
        for j in range(9):
            m.box('Seam',0,3.524,z-.5+j*.128,1.346,.015,.051)
    m.box('Alloy',0,3.388,.35,1.318,.105,.864,.046)
    return m


def rail_cabin(m, end, cab):
    length = end+7.305
    mid = (end-7.305)/2
    m.box('Seat',0,.995,mid,3.09,.048,length)
    m.box('Lining',0,2.82,mid,3.105,.143,length)
    m.box('Seat',0,1.868,end,3.17,1.811,.106)
    m.box('Trim',0,1.87,end-.062,.911,1.805,.035)
    if cab:
        m.seats.extend((0,1.491,5.067))
        m.box('Seat',0,1.211,5.067,.558,.56,.57,.068)
        m.box('Upholstery',0,1.889,4.858,.534,.98,.175,.076)
        m.box('Trim',0,1.442,6.143,2.633,.51,.78,.082)
        for x in (-.562,0,.562):
            m.box('Seat',x,1.73,5.839,.535,.24,.267,.05)
            m.box('Display',x,1.751,5.697,.406,.136,.021)
            m.box('Interior',x,1.856,5.81,.36,.021,.046)
        for s in (-1,1):
            m.line('Trim',[(s*.179,1.505,5.726),(s*.179,1.85,5.459)],.035)
    count = 10 if cab else 13
    for s in (-1,1):
        m.box('Lining',s*1.379,2.649,mid,.383,.211,length)
        m.box('Interior',s*1.177,2.564,mid,.075,.071,length)
        m.box('Rail',s*.63,2.521,mid,.04,.04,length)
        for j in range(count):
            z = (j+.5)*length/count-7.305
            m.box('Coach',s*1.631,2.136,z-.475,.076,1.278,.146)
            m.box('Trim',s*1.589,2.136,z-.475,.036,1.278,.168)
            if j in (1,count-2):
                for offset in (-.393,.393):
                    m.box('Rail',s*.63,1.827,z+offset,.046,1.614,.046)
                continue
            m.box('Seat',s*1.04,1.224,z,.872,.406,.478)
            for x in (s*1.301,s*.779):
                m.seats.extend((x,1.427,z))
                m.box('Upholstery',x,1.728,z-.195,.477,.699,.124)
                m.box('Seat',x,2.073,z-.186,.42,.142,.124)
                m.box('Lining',x,2.073,z-.12,.297,.113,.021)


def maglev(cab):
    m = Model('Arrow' if cab else 'Carriage')
    end = 4.38 if cab else 7.29
    profile = [(-7.46,1.478,.225,3.202,.462), (-7.34,1.635,.124,3.316,.516),
               (end,1.635,.124,3.316,.516)]
    glass = [(-7.34,1.638,1.451,2.814,.065),(end,1.638,1.451,2.814,.065)]
    if cab:
        profile.extend([(5.07,1.63,.124,3.276,.514), (5.61,1.603,.14,3.113,.494),
                        (6.35,1.551,.185,2.672,.487), (7.028,1.428,.237,1.975,.511),
                        (7.494,1.25,.325,1.409,.481), (7.686,1.051,.461,1.226,.355),
                        (7.737,.788,.61,1.092,.23)])
        glass.extend([(5.07,1.63,1.451,3.271,.508), (5.61,1.603,1.451,3.113,.494),
                      (6.35,1.551,1.451,2.672,.487), (7.028,1.428,1.412,1.975,.278),
                      (7.494,1.25,1.272,1.409,.067)])
        m.box('Trim',0,1.089,7.666,1.585,.224,.193,.087)
        m.box('Cobalt',0,.58,7.578,1.745,.161,.183,.074)
        for s in (-1,1):
            m.box('LED',s*.705,1.167,7.766,.339,.108,.052,.021)
            m.line('Coach',[(s*1.63,1.492,5.94),(s*1.598,2.49,5.64),
                            (s*1.47,3.023,5.349),(s*1.12,3.261,5.073)],.071)
            m.line('Cobalt',[(s*1.64,1.176,4.296),(s*1.646,1.176,5.031),
                             (s*1.61,1.118,5.688),(s*1.521,.93,6.412),
                             (s*1.298,.718,7.13)],.097)
            m.line('Trim',[(s*1.081,1.432,7.486),(s*.84,1.51,7.469),
                           (s*.219,1.679,7.341)],.018)
    else:
        profile.append((7.447,1.489,.223,3.206,.457))
        m.box('Trim',0,1.675,7.381,2.984,2.899,.179,.081)
    # Keep the curved shoulders and belly, leaving the window belt open.
    roof, base = [], []
    for z,w,b,t,r in profile:
        ring = contour(z,w,b,t,r)
        if z <= end or (cab and z == 5.07):
            roof.append(ring[:10]+[(-w,2.732,z),(w,2.732,z)])
        sill = min(t,1.523)
        floor = .967 if z <= 5.07 or not cab else sill
        base.append([(w,sill,z),(.94*w,floor,z),(-.94*w,floor,z),(-w,sill,z)]+ring[10:])
    m.loft('Coach',roof)
    m.loft('Coach',base)
    m.shell('RailGlass',glass)
    rail_cabin(m,end,cab)
    m.box('Cobalt',0,.366,0,3.241,.577,14.709,.253)
    m.box('Trim',0,1.675,-7.536,2.962,2.899,.325,.146)
    for s in (-1,1):
        length = end+7.305
        mid = (end-7.305)/2
        m.box('Cobalt',s*1.638,1.105,mid,.029,.356,length)
        m.box('Cobalt',s*1.638,.665,mid,.025,.044,length)
        m.box('Trim',s*1.638,1.521,mid,.039,.071,length)
        for z in (-5.02,end-1.55):
            m.box('Seam',s*1.672,1.719,z,.018,2.571,.046)
        m.box('Chrome',s*1.638,2.791,mid,.018,.055,length)
        m.box('Seam',s*1.636,.817,mid,.015,.038,length)
        m.box('Trim',s*1.608,1.675,-7.506,.089,2.746,.244)
        for j in range(3):
            m.box('Alloy',s*1.664,1.686,-7.576+j*.066,.028,2.437,.032)
        m.box('Seam',s*1.05,3.299,mid,.053,.048,length)
    return m


def skimmer():
    m = Model('Skimmer')
    m.shell('Alloy', [(-2,.19,.12,.42,.12),(-.6,.67,0,.526,.19),
                      (.9,.632,.058,.535,.19),(1.86,.228,.28,.532,.11)])
    m.box('PodGlass',0,.708,.254,1.071,.501,1.62,.224)
    m.box('Trim',0,.539,.254,.971,.075,1.46,.033)
    m.box('Seat',0,.704,.097,.533,.307,.823,.062)
    m.box('Display',0,.752,.52,.431,.112,.044)
    for z in (-.187,.064,.315):
        m.box('Alloy',0,.863,z,.418,.029,.137)
    for s in (-1,1):
        m.box('Interior',s*.37,.624,.222,.052,.043,1.012)
        m.line('Trim',[(s*.535,.529,-.209),(s*.518,.797,-.209),
                       (s*.338,.952,-.209),(0,.956,-.209)],.023)
        m.line('Alloy',[(s*.261,.42,-.873),(s*2.553,.789,-.265),(s*2.92,1.116,-.141)],.091)
        m.box('Trim',s*1.934,.689,-.278,.474,.367,1.753,.156)
        m.box('LED',s*1.925,.68,.603,.303,.091,.046)
        m.box('LED',s*.396,.377,1.491,.186,.078,.064)
    return m


def commuter():
    m = Model('Commuter')
    m.box('Jacket',0,1.175,0,.432,.603,.262,.122)
    m.box('Trim',0,.979,0,.391,.278,.279,.091)
    m.box('Skin',0,1.562,.038,.193,.293,.218,.091)
    m.box('Trim',0,1.636,0,.217,.186,.242,.087)
    m.box('Trim',0,1.233,-.161,.36,.363,.168,.074)
    for s in (-1,1):
        m.line('Jacket',[(s*.151,1.386,0),(s*.248,1.173,-s*.085),(s*.244,.928,.072-s*.136)],.069)
        m.line('Trim',[(s*.109,.963,0),(s*.104,.529,.098+s*.149),(s*.119,.113,s*.247)],.086)
        m.box('Tire',s*.119,.081,.049+s*.247,.149,.129,.281,.051)
    return m


window = bpy.context.window
original = window.scene
stage = bpy.data.scenes.new('Meridian Fleet Export')
objects = []
materials = {}
try:
    window.scene = stage
    for model in (saloon(), touring(False), touring(True), coupe(), express(), rider(), rider(True),
                  maglev(True), maglev(False), skimmer(), commuter()):
        body = model.build(stage, materials)
        objects.append(body)
        for i, (axle, position) in enumerate(model.axles):
            if i == 0:
                pair = axle.build(stage, materials)
            else:
                pair = pair.copy()
                stage.collection.objects.link(pair)
            pair.parent = body
            pair.location = position
            objects.append(pair)
    bpy.context.view_layer.update()
    status = bpy.ops.export_scene.gltf(filepath=output, export_format='GLB',
                                       use_active_scene=True, export_yup=True,
                                       export_cameras=False, export_lights=False, export_extras=True)
    if 'FINISHED' not in status:
        raise RuntimeError(str(status))
    result = {obj.name: len(obj.data.polygons) for obj in objects}
finally:
    window.scene = original
    for obj in objects:
        mesh = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if not mesh.users:
            bpy.data.meshes.remove(mesh)
    bpy.data.scenes.remove(stage)
    for mat in materials.values():
        bpy.data.materials.remove(mat)
