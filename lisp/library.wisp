(defun wave (x frequency amplitude)
  (mul amplitude (sin (add (mul x frequency) "t"))))

(defmacro turbulence (p)
  `(add (noise ,p)
        (mul (div 1 2) (noise (mul ,p 2)))))

(defun pulse (speed)
  (add (div 1 2) (mul (div 1 2) (sin (div "t" speed)))))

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
