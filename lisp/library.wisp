(defun wave (x frequency amplitude)
  (mul amplitude (sin (add (mul x frequency) "t"))))

(defmacro turbulence (p)
  `(add (noise ,p)
        (mul (div 1 2) (noise (mul ,p 2)))))

(defun pulse (speed)
  (add (div 1 2) (mul (div 1 2) (sin (div "t" speed)))))

; Depth-optimal balanced CSG reduction (keeps AST depth O(log N)).
(defun take-n (xs n)
  (if (or (eq? n 0) (not xs)) nil
      (cons (head xs) (take-n (tail xs) (- n 1)))))

(defun drop-n (xs n)
  (if (or (eq? n 0) (not xs)) xs
      (drop-n (tail xs) (- n 1))))

(defun build-balanced (op forms)
  (let ((n (length forms)))
    (if (eq? n 1) (head forms)
        (let ((mid (/ n 2)))
          (list op (build-balanced op (take-n forms mid))
                   (build-balanced op (drop-n forms mid)))))))

(defmacro union-all (&rest forms)
  (build-balanced 'union forms))

; Higher-order Wyvill BlobTree / Pan shape combinators.
(defun with-shift (v shape)
  (fn (p) (apply shape (list (translate p v)))))

(defun with-spin-y (angle shape)
  (fn (p) (apply shape (list (rotate-y p angle)))))

(defun with-twist (rate shape)
  (fn (p) (apply shape (list (twist p rate)))))

(defun with-smooth (k a b)
  (fn (p) (smooth-union (apply a (list p)) (apply b (list p)) k)))

; Defaults for older world buffers.
(defkernel weather 0)
(defkernel erosion 0)
(defkernel growth 0)
(defkernel adaptation 0)

(defun scene (p) (sphere p 1))
(defun material (p) (rgb 1 1 1))
(defun sun-direction () (vec3 1 1 1))
(defun sun-power () 1)

; Shared 3D environment. The last three controls are percentages.
(defun ground-enabled () 1)
(defun metalness () 0)
(defun sky-haze () 0)
(defun impact-rings () 0)

; Extended PBR optics & material controls.
(defun roughness () 48)       ; 0..100
(defun iridescence () 0)      ; 0..100 Belcour-Barla thin-film blend
(defun film-thickness () 380) ; 0..1200 nanometers
(defun emission () 0)         ; 0..100 emissive glow multiplier
(defun transmission () 0)     ; 0..100 Snell refraction + dispersion
(defun clearcoat () 0)        ; 0..100 dielectric clearcoat

; Atmosphere, optical & camera controls.
(defun sky-mood () 0)         ; 0=Auto/Sunset 1=Dawn 2=Storm 3=Alien 4=Aurora 5=Abyss 6=Sanctuary
(defun fog-density () 45)     ; 0..100 exponential height fog
(defun god-rays () 55)        ; 0..100 volumetric light shafts
(defun caustics () 60)        ; 0..100 dual-projection water caustics
(defun curvature () 0)        ; 0..100 Thurston Nil optical space curvature
(defun exposure () 100)       ; 50..200 linear exposure percent

; 2D GPU physics & artificial life simulation controls.
(defun sim-mode () 0)         ; 0=Shallow-Water+Mist 1=Gray-Scott Coral 2=Lenia Reef 3=Canyon Erosion
(defun sim-steps () 1)        ; 1..6 substeps per compute tick
(defun reef-relief () 0)      ; 0..100 3D living coral/Lenia extrusion
(defun biolum () 0)           ; 0..100 living emissive bioluminescence

; Procedural WebAudio soundscape controls.
(defun audio-root () 38)      ; MIDI root note 24..72 (38 = D2)
(defun audio-scale () 0)      ; 0=Lydian 1=Phrygian 2=Dorian 3=Pentatonic 4=Hirajoshi 5=Harmonic
(defun audio-density () 45)   ; 0..100 chime/drip activity
(defun audio-timbre () 25)    ; 0..100 woody/harp -> crystalline/metallic
