; Trusted GPU policy. Each row is opcode, cost, WGSL spelling, result,
; and input types in stack order (last argument first).
(defun instructions ()
  '(("add"        1 "+"              scalar scalar scalar)
    ("sub"        1 "-"              scalar scalar scalar)
    ("mul"        1 "*"              scalar scalar scalar)
    ("div"        1 "safeDiv"        scalar scalar scalar)
    ("sin"        1 "sin"            scalar scalar)
    ("cos"        1 "cos"            scalar scalar)
    ("abs"        1 "abs"            scalar scalar)
    ("fract"      1 "fract"          scalar scalar)
    ("floor"      1 "floor"          scalar scalar)
    ("min"        1 "min"            scalar scalar scalar)
    ("max"        1 "max"            scalar scalar scalar)
    ("mix"        1 "mix"            scalar scalar scalar scalar)
    ("exp"        2 "safeExp"        scalar scalar)
    ("clamp"      1 "safeClamp"      scalar scalar scalar scalar)
    ("smoothstep" 2 "safeSmoothstep" scalar scalar scalar scalar)
    ("bell"       3 "bell"           scalar scalar scalar scalar)
    ("ridge" 25     "ridge"          scalar scalar)
    ("noise"      4 "noise"          scalar scalar)
    ("point"      1 "vec2"           vec2 scalar scalar)
    ("length"     1 "length"         scalar vec2)
    ("dot"        1 "dot"            scalar vec2 vec2)
    ("rgb"        1 "vec3"           color scalar scalar scalar)
    ("blend"      1 "mix"            color scalar color color)))

(defun geometry ()
  '(("coord-x"          1 "coordX"          scalar vec3)
    ("vault"           18 "sdVault"         sdf scalar scalar vec3)
    ("drips"           24 "sdDrips"         sdf scalar scalar vec3)
    ("coord-y"          1 "coordY"          scalar vec3)
    ("coord-z"          1 "coordZ"          scalar vec3)
    ("gyroid-noise"    10 "gyroidFbm"       scalar vec3)
    ("fbm3"            14 "fbm3"            scalar vec3)
    ("voronoi3"        16 "voronoi3Edge"    scalar vec3)
    ("vec3"             1 "vec3f"           vec3 scalar scalar scalar)
    ("translate"        1 "movePoint"       vec3 vec3 vec3)
    ("rotateX"          3 "rotateX"         vec3 scalar vec3)
    ("rotateY"          3 "rotateY"         vec3 scalar vec3)
    ("rotateZ"          3 "rotateZ"         vec3 scalar vec3)
    ("twist"            4 "twistY"          vec3 scalar vec3)
    ("bend"             4 "bendX"           vec3 scalar vec3)
    ("polar-repeat"     5 "repeatPolar"     vec3 scalar vec3)
    ("repeat"           3 "repeat3"         vec3 vec3 vec3)
    ("mirror-fold"      2 "foldMirror"      vec3 vec3 vec3)
    ("plane-fold"       3 "foldPlane"       vec3 vec3 vec3)
    ("octa-fold"        2 "foldOcta"        vec3 vec3)
    ("icosa-fold"       7 "foldIcosa"       vec3 vec3)
    ("twist-fold"       4 "foldTwist"       vec3 scalar scalar vec3)
    ("sphere"           2 "sdSphere"        sdf scalar vec3)
    ("box"              3 "sdBox"           sdf vec3 vec3)
    ("torus"            3 "sdTorus"         sdf scalar scalar vec3)
    ("octahedron"       3 "sdOctahedron"    sdf scalar vec3)
    ("capsule"          4 "sdCapsule"       sdf scalar vec3 vec3 vec3)
    ("gyroid"           6 "sdGyroid"        sdf scalar vec3)
    ("schwarz-p"        4 "sdSchwarzP"      sdf scalar vec3)
    ("kifs"            16 "sdKifs"          sdf vec3 scalar vec3)
    ("menger"          12 "sdMenger"        sdf scalar vec3)
    ("apollonian"      16 "sdApollonian"    sdf scalar vec3)
    ("poincare"        22 "sdPoincare"      sdf scalar scalar vec3)
    ("hopf"            14 "sdHopf"          sdf scalar scalar vec3)
    ("kleinian"        16 "sdKleinian"      sdf scalar scalar vec3)
    ("union"            1 "min"             sdf sdf sdf)
    ("cut"              1 "cutShape"        sdf sdf sdf)
    ("intersect"        1 "max"             sdf sdf sdf)
    ("smooth"           3 "smoothMin"       sdf scalar sdf sdf)
    ("smooth-cut"       3 "smoothCut"       sdf scalar sdf sdf)
    ("smooth-intersect" 3 "smoothIntersect" sdf scalar sdf sdf)
    ("chamfer-union"    2 "chamferUnion"    sdf scalar sdf sdf)
    ("stairs-union"     4 "stairsUnion"     sdf scalar scalar sdf sdf)
    ("shell"            1 "shellSdf"        sdf scalar sdf)
    ("pipe"             2 "pipeSdf"         sdf scalar sdf sdf)
    ("round-sdf"        1 "roundSdf"        sdf scalar sdf)
    ("relax-sdf"        1 "relaxSdf"        sdf scalar sdf)))

(defun scene-op (op expected)
  (or (lookup-op op (instructions))
      (and (or (eq? expected 'sdf) (eq? expected 'surface) (eq? expected 'vec3))
           (lookup-op op (geometry)))))

(defun lookup-op (name rows)
  (if rows
      (if (equal? name (head (head rows))) (head rows)
          (lookup-op name (tail rows)))
      nil))

(defun digit (n digits)
  (if (eq? n 0) (head digits) (digit (- n 1) (tail digits))))

(defun decimal (n)
  (string-append
    (if (< n 10) "" (decimal (/ n 10)))
    (digit (mod n 10) '("0" "1" "2" "3" "4" "5" "6" "7" "8" "9"))))

(defun arguments-text (args)
  (if (tail args)
      (string-append (head args) ", " (arguments-text (tail args)))
      (head args)))

(defun shader-text (name args)
  (if (or (equal? name "+") (equal? name "-") (equal? name "*"))
      (string-append "(" (head args) " " name " " (second args) ")")
      (string-append name "(" (arguments-text args) ")")))

; Trusted write-once SSA local register helpers (placed after scene-op).
(defun reg-names () '("v0" "v1" "v2" "v3" "v4" "v5" "v6" "v7"))

(defun nth-item (n xs)
  (if xs (if (eq? n 0) (head xs) (nth-item (- n 1) (tail xs))) nil))

(defun fourth-item (xs) (nth-item 3 xs))

(defun append-slot (xs item)
  (if xs (cons (head xs) (append-slot (tail xs) item)) (list item)))

(defun reg-index (op names i)
  (if names
      (if (equal? op (head names)) i (reg-index op (tail names) (+ i 1)))
      nil))

(defun wgsl-type (ty)
  (cond ((eq? ty 'vec2) "vec2f")
        ((or (eq? ty 'vec3) (eq? ty 'color)) "vec3f")
        (t "f32")))

(defun join-stmts (stmts tail-text)
  (if stmts
      (string-append (head stmts) " " (join-stmts (tail stmts) tail-text))
      tail-text))

; Stack entries are (type text depth). Only table spellings reach shader-text.
(defun consume (signature stack args depth)
  (cond
    ((> depth 16) "Shader too complex")
    ((not signature) (list stack args depth))
    ((or (not stack) (not (eq? (head signature) (head (head stack)))))
     "Invalid shader operands")
    (t (let ((item (head stack)))
         (consume (tail signature) (tail stack) (cons (second item) args)
                  (if (> depth (third item)) depth (+ 1 (third item))))))))

(defun apply-op (row code stack locals stmts budget max-d expected)
  (if row
      (let* ((signature (tail (tail (tail row))))
             (values (consume (tail signature) stack nil 1)))
        (if (string? values) values
            (let ((d (third values)))
              (execute-ssa code
                (cons (list (head signature) (shader-text (third row) (second values)) d)
                      (head values))
                locals stmts (- budget (second row))
                (if (> d max-d) d max-d) expected))))
      "Unknown shader instruction"))

(defun literal (op expected)
  (cond
    ((and (integer? op) (not (< op 0)) (< op 10001)) (string-append (decimal op) ".0"))
    ((equal? op "x") "x")
    ((equal? op "t") "t")
    ((eq? expected 'kernel)
     (cond
       ((equal? op "water") "water")
       ((equal? op "slope") "slope")
       ((equal? op "plants") "plants")
       ((equal? op "trait") "affinity")
       ((equal? op "offspring") "offspring")
       ((equal? op "rain") "rain")
       ((equal? op "wear") "wear")
       (t nil)))
    (t nil)))

(defun result-type (target)
  (cond ((eq? target 'kernel) 'scalar)
        ((eq? target 'surface) 'color)
        (t target)))

(defun execute-ssa (code stack locals stmts budget max-d expected)
  (cond
    ((< budget 0) "Shader too complex")
    ((not code)
     (if (and stack (not (tail stack)) (eq? (head (head stack)) (result-type expected)))
         (let ((final-expr (second (head stack))))
           (list (if stmts
                     (join-stmts (reverse stmts) (string-append "return " final-expr ";"))
                     final-expr)
                 budget max-d (length locals)))
         "Invalid shader result"))
    ((and (or (eq? expected 'sdf) (eq? expected 'surface)) (equal? (head code) "p"))
     (execute-ssa (tail code) (cons (list 'vec3 "p" 0) stack)
                  locals stmts (- budget 1) max-d expected))
    ((and (integer? (head code)) (or (< (head code) 0) (> (head code) 10000)))
     "Shader integers must be between 0 and 10000")
    ((equal? (head code) "tee")
     (cond
       ((not stack) "Invalid shader operands")
       ((not (< (length locals) 8)) "Too many shader locals")
       (t (let* ((top (head stack))
                 (idx (length locals))
                 (name (nth-item idx (reg-names)))
                 (decl (string-append "let " name ": " (wgsl-type (head top)) " = " (second top) ";"))
                 (entry (list (head top) name (third top))))
            (execute-ssa (tail code)
                         (cons entry (tail stack))
                         (append-slot locals entry)
                         (cons decl stmts)
                         (- budget 1) max-d expected)))))
    (t (let* ((op (head code))
              (ridx (if (string? op) (reg-index op (reg-names) 0) nil)))
         (if (integer? ridx)
             (let ((slot (nth-item ridx locals)))
               (if slot
                   (execute-ssa (tail code) (cons slot stack)
                                locals stmts (- budget 1) max-d expected)
                   "Undefined shader local"))
             (let ((text (literal op expected)))
               (if text
                   (execute-ssa (tail code) (cons (list 'scalar text 0) stack)
                                locals stmts (- budget 1) max-d expected)
                   (apply-op (scene-op op expected) (tail code) stack
                             locals stmts budget max-d expected))))))))

(defun execute (code stack budget expected)
  (execute-ssa code stack nil nil budget 0 expected))

(defun percent (n) (and (integer? n) (not (< n 0)) (< n 201)))

(defun backend (terrain sky relief tide)
  (cond
    ((or (equal? terrain "type-error") (equal? sky "type-error")) "Wrong type in Wisp shader")
    ((not (and (list? terrain) (list? sky))) "Invalid instruction stream")
    ((not (and (percent relief) (percent tide))) "Relief and tide must be integers from 0 to 200")
    (t (let ((ground (execute terrain nil 96 'scalar)))
         (if (string? ground) ground
             (let ((air (execute sky nil (second ground) 'color)))
               (if (string? air) air
                   (vector (head ground) (head air) relief tide))))))))

(defun world-backend-v2 (terrain sky relief tide)
  (cond
    ((or (equal? terrain "type-error") (equal? sky "type-error")) "Wrong type in Wisp shader")
    ((not (and (list? terrain) (list? sky))) "Invalid instruction stream")
    ((not (and (percent relief) (percent tide))) "Relief and tide must be integers from 0 to 200")
    (t (let ((ground (execute terrain nil 96 'scalar)))
         (if (string? ground) ground
             (let ((air (execute sky nil (second ground) 'color)))
               (if (string? air) air
                   (let ((used-g (- 96 (second ground)))
                         (used-a (- (second ground) (second air))))
                     (vector (vector (head ground) (head air) relief tide)
                             (vector used-g 96 (third ground) (fourth-item ground)
                                     used-a 96 (third air) (fourth-item air)))))))))))

; Separate scalar instruction budget for four fixed simulation channels.
(defun check-kernels (streams budget outputs)
  (cond
    ((not streams) (apply #'vector (reverse outputs)))
    ((not (list? (head streams))) "Expected scalar kernel")
    (t (let ((out (execute (head streams) nil budget 'kernel)))
         (if (string? out) out
             (check-kernels (tail streams) (second out) (cons (head out) outputs)))))))

(defun check-kernels-v2 (streams budget outputs stats)
  (cond
    ((not streams) (vector (apply #'vector (reverse outputs)) (apply #'vector (reverse stats))))
    ((not (list? (head streams))) "Expected scalar kernel")
    (t (let ((out (execute (head streams) nil budget 'kernel)))
         (if (string? out) out
             (let ((used (- budget (second out))))
               (check-kernels-v2 (tail streams) (second out)
                                 (cons (head out) outputs)
                                 (cons (fourth-item out) (cons (third out) (cons 96 (cons used stats)))))))))))

(defun kernel-backend (weather erosion growth adaptation)
  (check-kernels (list weather erosion growth adaptation) 96 nil))

(defun kernel-backend-v2 (weather erosion growth adaptation)
  (check-kernels-v2 (list weather erosion growth adaptation) 96 nil nil))

(defun scene-check (streams types limits outputs)
  (cond
    ((not streams) (apply #'vector (reverse outputs)))
    ((not (list? (head streams))) "Wrong type in scene")
    (t (let ((out (execute (head streams) nil (head limits) (head types))))
         (if (string? out) out
             (scene-check (tail streams) (tail types) (tail limits)
                          (cons (head out) outputs)))))))

(defun scene-check-v2 (streams types limits outputs stats)
  (cond
    ((not streams) (vector (apply #'vector (reverse outputs)) (apply #'vector (reverse stats))))
    ((not (list? (head streams))) "Wrong type in scene")
    (t (let* ((lim (head limits))
              (out (execute (head streams) nil lim (head types))))
         (if (string? out) out
             (let ((used (- lim (second out))))
               (scene-check-v2 (tail streams) (tail types) (tail limits)
                               (cons (head out) outputs)
                               (cons (fourth-item out) (cons (third out) (cons lim (cons used stats)))))))))))

(defun scene-backend (shape surface sun power)
  (scene-check (list shape surface sun power) '(sdf surface vec3 scalar)
               '(64 32 24 16) nil))

(defun scene-backend-v2 (shape surface sun power)
  (scene-check-v2 (list shape surface sun power) '(sdf surface vec3 scalar)
                  '(192 96 48 24) nil nil))
