(defun wave (x frequency amplitude)
  (mul amplitude (sin (add (mul x frequency) "t"))))

(defmacro turbulence (p)
  `(add (noise ,p)
        (mul (div 1 2) (noise (mul ,p 2)))))

(defun pulse (speed)
  (add (div 1 2) (mul (div 1 2) (sin (div "t" speed)))))
