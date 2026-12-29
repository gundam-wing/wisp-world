; OBSIDIAN  /  a liquid-metal karst vault with thin-film iridescence
; The last two arguments are the vault radius and flow clock.
(defscene scene (p)
  (smooth-union
    (vault p 4 "t")
    (drips p 4 "t")
    (div 3 5)))

; Deep violet-black volcanic glass under a cold cyan strip of light.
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

; Oil-on-obsidian Belcour-Barla thin-film iridescence, caustics & spatial drip audio.
(defun roughness () 10)
(defun iridescence () 68)
(defun film-thickness () 340)
(defun clearcoat () 65)
(defun god-rays () 42)
(defun caustics () 88)
(defun exposure () 112)
(defun audio-root () 37)
(defun audio-scale () 1)
(defun audio-density () 74)
(defun audio-timbre () 82)
