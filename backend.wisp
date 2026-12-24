; Trusted GPU policy. Each row is opcode, cost, GLSL spelling, result,
; and input types in stack order (last argument first).
(defun instructions ()
  '(("add"    1 "+"       scalar scalar scalar)
    ("sub"    1 "-"       scalar scalar scalar)
    ("mul"    1 "*"       scalar scalar scalar)
    ("div"    1 "safeDiv" scalar scalar scalar)
    ("sin"    1 "sin"     scalar scalar)
    ("cos"    1 "cos"     scalar scalar)
    ("abs"    1 "abs"     scalar scalar)
    ("fract"  1 "fract"   scalar scalar)
    ("floor"  1 "floor"   scalar scalar)
    ("min"    1 "min"     scalar scalar scalar)
    ("max"    1 "max"     scalar scalar scalar)
    ("mix"    1 "mix"     scalar scalar scalar scalar)
    ("ridge" 25 "ridge"   scalar scalar)
    ("noise"  4 "noise"   scalar scalar)
    ("point"  1 "vec2"    vec2 scalar scalar)
    ("length" 1 "length"  scalar vec2)
    ("dot"    1 "dot"     scalar vec2 vec2)
    ("rgb"    1 "vec3"    color scalar scalar scalar)
    ("blend"  1 "mix"     color scalar color color)))

(defun geometry ()
  '(("coord-x"   1 "coordX"    scalar vec3)
    ("vault"    18 "sdVault"  sdf scalar scalar vec3)
    ("drips"    24 "sdDrips"  sdf scalar scalar vec3)
    ("coord-y"   1 "coordY"    scalar vec3)
    ("coord-z"   1 "coordZ"    scalar vec3)
    ("vec3"      1 "vec3f"     vec3 scalar scalar scalar)
    ("translate" 1 "movePoint" vec3 vec3 vec3)
    ("rotateY"   3 "rotateY"   vec3 scalar vec3)
    ("sphere"    2 "sdSphere"  sdf scalar vec3)
    ("box"       3 "sdBox"     sdf vec3 vec3)
    ("torus"     3 "sdTorus"   sdf scalar scalar vec3)
    ("union"     1 "min"       sdf sdf sdf)
    ("cut"       1 "cutShape"  sdf sdf sdf)
    ("intersect" 1 "max"       sdf sdf sdf)
    ("smooth"    3 "smoothMin" sdf scalar sdf sdf)))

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

(defun apply-op (row code stack budget expected)
  (if row
      (let* ((signature (tail (tail (tail row))))
             (values (consume (tail signature) stack nil 1)))
        (if (string? values) values
            (execute code
              (cons (list (head signature) (shader-text (third row) (second values))
                          (third values)) (head values))
              (- budget (second row)) expected)))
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

(defun execute (code stack budget expected)
  (cond
    ((< budget 0) "Shader too complex")
    ((not code)
     (if (and stack (not (tail stack)) (eq? (head (head stack)) (result-type expected)))
         (list (second (head stack)) budget)
         "Invalid shader result"))
    ((and (or (eq? expected 'sdf) (eq? expected 'surface)) (equal? (head code) "p"))
     (execute (tail code) (cons (list 'vec3 "p" 0) stack) (- budget 1) expected))
    ((and (integer? (head code)) (or (< (head code) 0) (> (head code) 10000)))
     "Shader integers must be between 0 and 10000")
    (t (let* ((op (head code)) (text (literal op expected)))
         (if text
             (execute (tail code) (cons (list 'scalar text 0) stack)
                      (- budget 1) expected)
             (apply-op (scene-op op expected) (tail code) stack budget expected))))))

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

; Separate scalar instruction budget for four fixed simulation channels.
(defun check-kernels (streams budget outputs)
  (cond
    ((not streams) (apply #'vector (reverse outputs)))
    ((not (list? (head streams))) "Expected scalar kernel")
    (t (let ((out (execute (head streams) nil budget 'kernel)))
         (if (string? out) out
             (check-kernels (tail streams) (second out) (cons (head out) outputs)))))))

(defun kernel-backend (weather erosion growth adaptation)
  (check-kernels (list weather erosion growth adaptation) 96 nil))

(defun scene-check (streams types limits outputs)
  (cond
    ((not streams) (apply #'vector (reverse outputs)))
    ((not (list? (head streams))) "Wrong type in scene")
    (t (let ((out (execute (head streams) nil (head limits) (head types))))
         (if (string? out) out
             (scene-check (tail streams) (tail types) (tail limits)
                          (cons (head out) outputs)))))))

(defun scene-backend (shape surface sun power)
  (scene-check (list shape surface sun power) '(sdf surface vec3 scalar)
               '(64 32 24 16) nil))
