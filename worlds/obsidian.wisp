; OBSIDIAN  /  a liquid vault
; The last two arguments are the vault radius and flow clock.
(defscene scene (p)
  (smooth-union
    (vault p 4 "t")
    (drips p 4 "t")
    (div 3 5)))

; Deep violet-black metal under a cold strip of light.
(defun material (p)
  (rgb (div 5 100) (div 4 100) (div 9 100)))
(defun sun-direction () (vec3 1 2 (sub 0 4)))
(defun sun-power () (div 3 2))
(defun sky () (rgb (div 2 5) (div 3 4) 1))
(defun terrain () 0)
(defun relief () 85)
(defun tide () 55)

; Hide the hillside and use the sky color for interior haze.
(defun ground-enabled () 0)
(defun metalness () 100)
(defun sky-haze () 100)
(defun impact-rings () 100)
