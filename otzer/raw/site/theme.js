oz_cache = {};
var myPlaylist;
var playing = 0;
var nonPlaylist = false;
var loadmore_paged = 1;
jQuery(function($){
	ticker_info();
	$('.clearOnFocus').clearOnFocus();
	
	if($('.page-template-template_play-php,.page-template-template_play2-php').length>0) {

        $('.icon-mlist').click(function(event){
        	if($("#playlist").width() > 0){
                $("#playlist").animate({width:'0%'}, 200); 
                //$("#search_result").animate({width:'94%'}, 200);         
                
            }else {
                $("#playlist").animate({width:'350px'/*'28%'*/}, 200);
                //$("#search_result").animate({width:'68%'}, 200);
            }
            event.preventDefault();
        });
        $('#mini-nav button').click(function(e){
        	$('#main section.active, #mini-nav button').removeClass('active');
        	$(this).addClass('active');
        	$('.uptop').click();
        	switch(true){
        		case $(this).hasClass('mlist'):
        			$('#playlist').addClass('active');
        			return;
        			break;
        		case $(this).hasClass('results'):
        			$('#search_results').addClass('active');
        			return;
        			break;
        		case $(this).hasClass('tools'):
        			$('#search_tools').addClass('active');
        			$('#search_tools, #player_wrap header').removeClass('min');
        			$('.block-search form *, .accordion, #search_tools .heading').show();
        			return;
        			break;
        	}
        	
        });
        $('body').click(function(e){
        	if($('body').width() <= 600){return;}
        	toggle_search_tools('hide');
        });
        $('#search_tools,.block-search a.icon-search').click(function(e){
        	if($('#search_tools').hasClass('min')){
	        	toggle_search_tools('show');
	        }
        	e.stopPropagation();
        });
        //$('.music-table').stickyTableHeaders();
		
		$('.oz-filters li > a').click(function(evt){
			evt.preventDefault();
		});
		$('.oz-filters h4 a>i,.oz-filters li>a').click(function(evt){
			evt.preventDefault();
			evt.stopPropagation();
			$('#clear-filters').css('visibility','visible');
			$target = $(evt.target).closest('a');
			$target.toggleClass('selected-filter').children('i').toggleClass('icon-checkbox').toggleClass('icon-checkbox-checked');
			toggleSelectedFilter($target.closest('.accordion').data('tax'),$target.data('catid'),$.trim($target.text()));
			loadmore_paged = 1;
			oz_query();
		});
		
		$('.list-links ul.nomarg').on('click','i',function(evt){
			evt.preventDefault();
			evt.stopPropagation();
			if($(evt.target).closest('li').is('#text-search-tag')) {
				$('#oz-search').val('');
				$('#text-search-tag').html('').closest('#text-search-words').hide();
				if($('.oz-filters a.selected-filter').length==0) {
					$('#clear-filters').css('visibility','hidden');
				}
			} else {
				var anchor = $(evt.target).closest('a');
				var target = $('.accordion[data-tax='+anchor.data('tax')+'] li.cat-item-'+anchor.data('catid')).find('>h4>a,>a');
				target.toggleClass('selected-filter');
				target.children('i').toggleClass('icon-checkbox').toggleClass('icon-checkbox-checked');
				toggleSelectedFilter(target.closest('.accordion').data('tax'),target.data('catid'),$.trim(target.text()));
			}
			loadmore_paged = 1;
			oz_query();
		});
		
		/*
		$('#pagination-top,#pagination-bottom').on('click','a.page-numbers',function(evt){
			evt.preventDefault();
			oz_query($(evt.target).data('page'));
		});
		*/
		$('#load-more').click(function(evt){
			oz_query(++loadmore_paged);
		});
		
		$("li.accordion-inner").accordion({
			animate: false,
			autoHeight: false,
			collapsible: true,
			active: false,
			beforeActivate: function( event, ui ) {
				$(this).siblings('li.accordion-inner').accordion('option','active', false);
				//console.log(this.getBoundingClientRect().top);
			}
		});
		
		$("div.accordion").accordion({
			animate: false,
			autoHeight: false,
			collapsible: true,
			active: false,
			beforeActivate: function( event, ui ) {
				$(this).siblings('div.accordion').accordion('option','active', false);
				//console.log(this.getBoundingClientRect().top);
				$('body').scrollTop(0);
			}
		});
		
		myPlaylist = new jPlayerPlaylist({
			jPlayer: "#mp3-player",
			cssSelectorAncestor: "#jp-audio"
		}, [
		    /*
		    {mp3:"http://.mp3"},
		    {mp3:"http://.mp3"},
		    {mp3:"http://.mp3"},
		    {mp3:"http://.mp3"}
		    */
		], {
			/*
			ready: function (event) {
				$(this).jPlayer("setMedia", {
					mp3:"http://.mp3"
				}).jPlayer("play");
			},
			*/
			playlistOptions: {
				removeTime: 0
			},
			swfPath: "/wp-content/themes/otzar/js/Jplayer.swf",
			supplied: "mp3",//,m4a,webma,oga,fla,wav,rtmpa", TODO
			wmode: "window",
			smoothPlayBar: true,
			play: function() {
				var ID = null;
				if(nonPlaylist) {
					ID = $('#mp3-player').data('jPlayer').status.media.ID;
				} else {
					ID = myPlaylist.playlist[myPlaylist.current].ID;
				}
				var track = oz_cache[ID];
				$('#jp-audio > .info > .name').text(track.display_title);
				$('#jp-audio > .info > .artist').text(first_prop(first_prop(track.oz_presenter)));
				
				var courtesy = '';
				if(track.hasOwnProperty('courtesy')) {
					if(track.courtesy.url) {
						courtesy = '&#1489;&#1495;&#1505;&#1493;&#1514; <a href="http://'+track.courtesy.url+'" target="_blank">' + track.courtesy.courtesy + '</a>';
					} else {
						courtesy = '&#1489;&#1495;&#1505;&#1493;&#1514; ' + track.courtesy.courtesy;
					}
				}
				$('#jp-audio > .info > .courtesy').html(courtesy);
				
				ticker_info();

				$('.controls2 > button.oz-dload').data('id',ID);
				if(track.hasOwnProperty('attachment')) {
					$('.controls2 .lyrics').show().click(function(evt){
						var win=window.open(track.attachment, '_blank');
						win.focus();
					});
				} else {
					$('.controls2 .lyrics').hide().off('click');
				}
				updatePlaying(ID);
			},
			cssSelector: {
				play: '.play-song',
				pause: '.pause-song',
				playBar: '.bar-played',
				mute: '.volume0',
				unmute: '.volume1',
				currentTime: '.current-time',
				duration: '.total-time'
			},
			keyEnabled: true,
			timeFormat: {showHour: true},
			volume: 1
		});
		
		$("#mp3-player").bind($.jPlayer.event.progress, function (event) {
			$(".bar-downloaded").css("width",event.jPlayer.status.seekPercent+"%");
		});
		
		$( "#jp-audio .bar" ).click(function(e) {		
			var offset = $(this).offset();
			var thisWidht = $(this).width();
			var whereClicked = (e.clientX - offset.left);
			var per = Math.round(( whereClicked / thisWidht ) * 100);
			var invertedPer = Math.abs(100 - per);
			//alert(invertedPer);
			$("#mp3-player").jPlayer("playHead", invertedPer);
		});
		
		$(".list-music").click(function(e) {
			tooglePlayList();
		});
		
		
		$('#oz-search').keypress(function(evt){
			if(evt.which !== 13) {
				return;
			}
			evt.preventDefault();
			loadmore_paged = 1;
			oz_query();
		});
		
		

		/*
		$('#filter-'+tax).css('display','inline-block');
		$('#filter-'+tax+' > ul').append(
			'<li id="'+tax+'-'+term_ID+'" title="'+esc_quots(title_hier)+'"><a data-catid="'+term_ID+'" data-tax="'+tax+'">'+term+'<i class="icon-x"></i></a></li>'
		);
		*/
		$('.icon-search').click(function(evt){
			evt.preventDefault();
			evt.stopPropagation();
			loadmore_paged = 1;
			oz_query();
		});
		
		$('.playlist-table').on('click','td.title',function(){
			var $this = $(this);
			nonPlaylist = false;
			//var ID = $this.find('.oz-dload').data('id');
			//var track = oz_cache[ID];
			myPlaylist.play(parseInt($this.closest('tbody').children().index($this.closest('tr'))));
			//$('#jp-audio > .info > .name').text(track.display_title);
			//$('#jp-audio > .info > .artist').text(first_prop(track.oz_presenter));
			//updatePlaying(ID);
		});
		
		$('.jp-next,.jp-previous').click(function(){
			nonPlaylist = false;
		});
		
		$('table.music-table > tbody,table.playlist-table > tbody,.controls2').on('click','.oz-dload',function(evt){
			evt.preventDefault();
			$this = $(this);
			var teh_ID = $this.data('id');
			var track = oz_cache[teh_ID];
			
			if(track.src.startsWith(window.location.origin)){
    			var jqXhr = $.ajax({
    				url: ajax_object.ajax_url,
    				type: 'GET',
    				cache: false,
    				dataType: 'text',
    				data: {action:'oz_dload',ID:teh_ID,v:1},
    				statusCode: {
    					200: function(){
    						jqXhr.abort();
    						window.location.href=ajax_object.ajax_url+'?action=oz_dload&ID='+teh_ID;
    					}
    				}
    			}).done(function(data){console.log('done:', data);}).fail(function(){console.log('fail');});
			} else {
    			jQuery.ajax({
                    url: track.src,
                    //cache: false,
                    xhrFields: { responseType: 'blob' },
                    success: function(data) {
                        var link = document.createElement("a");
                        link.style.display = 'none';
                        link.download = track.fname;
                        link.href = window.URL.createObjectURL(data);
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        window.URL.revokeObjectURL(link.href);
                    },
                    error: function() {}
                });
			}
		});

		
		if((browseFilter.hasOwnProperty('search') || browseFilter.hasOwnProperty('filters')) && browseFilter.hasOwnProperty('data')) {
			none = false;
			processResults(browseFilter.data,browseFilter.order,browseFilter.results_count);
			none = true;
			
			var numFilters = 0, singleFilterTax = '', singleFilterTermID = null;
			
			if(!$.isEmptyObject(browseFilter.filters)) {
				$.each(browseFilter.filters,function(tax,terms){
					numFilters++;
					singleFilterTax = tax;
					$.each(terms,function(term_ID,term_slug){
						singleFilterTermID = term_ID;
						var target = $('.accordion[data-tax='+tax+'] li.cat-item-'+term_ID).find('>h4>a,>a');
						target.toggleClass('selected-filter');
						target.children('i').removeClass('icon-checkbox').addClass('icon-checkbox-checked');
						toggleSelectedFilter(tax,target.data('catid'),$.trim(target.text()));
					});
				});
				$('#clear-filters').css('visibility','visible');
				
				if(numFilters == 1) {
					$('.accordion[data-tax='+singleFilterTax+'] a[data-catid='+singleFilterTermID+']').parentsUntil('.filters','.accordion,.accordion-inner').find('>h3,>h4>a').click();
				}
			}
			/*var oz_latest_results = localStorage.getItem('oz_latest_results');
			if(oz_latest_results != null) {
				oz_latest_results = JSON.parse(oz_latest_results);
				oz_latest_results.filters = browseFilter.filters;
			} else {
				oz_latest_results = {pagination:'',data:{},filters:browseFilter,results_count:null};
			}*/
			//$('#pagination-top,#pagination-bottom').html(browseFilter.pagination);
			if(!$.isEmptyObject(browseFilter.filters)) {
				var fixedFilters = {};
				$.each(browseFilter.filters,function(tax,terms){
					$.each(terms,function(term_ID,slug_heb){
						if(fixedFilters.hasOwnProperty(tax) && fixedFilters[tax].length>0) {
							fixedFilters[tax].push(term_ID);
						} else {
							fixedFilters[tax] = [term_ID];
						}
					});
				});
				browseFilter.filters = fixedFilters;
			}
			if(typeof browseFilter.search != 'undefined' && browseFilter.search) {
				$('#oz-search').val(browseFilter.search);
				$('#text-search-tag').html('<a>'+$.trim(browseFilter.search)+'<i class="icon-x"></i></a>').closest('#text-search-words').show();
				$('#clear-filters').css('visibility','visible');
			}
			localStorage.setItem('oz_latest_results', JSON.stringify(browseFilter));
			localStorage.setItem('oz_latest_results_ts', new Date().getTime());
		} else {
			var latest = localStorage.getItem('oz_latest_results');
			var latest_ts = localStorage.getItem('oz_latest_results_ts');
			if(latest != null && latest_ts != null && parseInt(latest_ts) > (new Date().getTime() - 3600000)) {
				$('.box .message').hide();
				$('#criteria, #results_wrap').show();
				latest = JSON.parse(latest);
				none = false;
				processResults(latest.data,latest.order,latest.results_count);
				none = true;
				$.each(latest.filters,function(tax,terms){
					$.each(terms,function(idx,term_ID){
						var target = $('.accordion[data-tax='+tax+'] li.cat-item-'+term_ID).find('>h4>a,>a');
						target.toggleClass('selected-filter');
						target.children('i').removeClass('icon-checkbox').addClass('icon-checkbox-checked');
						toggleSelectedFilter(tax,target.data('catid'),$.trim(target.text()));
					});
					$('#clear-filters').css('visibility','visible');
				});
				//$('#pagination-top,#pagination-bottom').html(latest.pagination);
				if(typeof latest.search != 'undefined' && latest.search) {
					$('#oz-search').val(latest.search);
					$('#text-search-tag').html('<a>'+$.trim(latest.search)+'<i class="icon-x"></i></a>').closest('#text-search-words').show();
					$('#clear-filters').css('visibility','visible');
				}
			} else {
				localStorage.removeItem('oz_latest_results');
				localStorage.removeItem('oz_latest_results_ts');
			}
		}
		
		if(!$.isEmptyObject(browsePlaylist)) {
			$.each(browsePlaylist.order,function(idx,ID){
				oz_cache[ID] = browsePlaylist.data[ID];
				addToPlayList(ID,false);
			});
			$('.icon-mlist,.mlist').click();
		} else {
			var savedpl = localStorage.getItem('oz_persisted_playlist');
			if(savedpl != null) {
				savedpl = JSON.parse(savedpl);
				$.each(savedpl,function(key,val) {
					if(!oz_cache.hasOwnProperty(key)) {
						oz_cache[key] = val;
					}
					addToPlayList(key,false);
				});
			}
		}
	}
});

//*
function toggleSelectedFilter(tax,term_ID,term) {
	var $ = jQuery;
	if($('#'+tax+'-'+term_ID).length>0) { // toggle off
		var ul = $('#'+tax+'-'+term_ID).parent();
		$('#'+tax+'-'+term_ID).remove();
		if(ul.find('li').length==0) {
			$('#filter-'+tax).css('display','none');
		}
	} else { // toggle on
		var title_hier = $('.accordion[data-tax="'+tax+'"] a[data-catid='+term_ID+']').parentsUntil('.filters','.accordion,.accordion-inner').find('>h3,>h4').map(function(){
			return $.trim(this.innerText);
		}).get().join(' &gt; ') + ' &gt; ' + term;
		$('#filter-'+tax).css('display','inline-block');
		$('#filter-'+tax+' > ul').append(
			'<li id="'+tax+'-'+term_ID+'" title="'+esc_quots(title_hier)+'"><a data-catid="'+term_ID+'" data-tax="'+tax+'">'+term+'<i class="icon-x"></i></a></li>'
		);
	}
}
//*/

function addToPlayList(ID,show) {
	var $ = jQuery;
	var track = oz_cache[ID];
	myPlaylist.add({
		mp3:track.src,
		'ID':ID
	});
	var last_tr = $('.playlist-table tr').last();
	$('.playlist-table tbody').append(
        '<tr class="' + (last_tr.length>0 && last_tr.hasClass('even') ? 'odd' : 'even') + ' track-'+ID+'">' +
            '<td class="col-options">' +
            '<a class="oz-dload" data-id="'+ID+'" title="&#1492;&#1493;&#1512;&#1491;&#1492;"><i class="icon-download"></i></a>' +
            '<a onclick="removeFromPlayList(jQuery(this).closest(\'tr\'));event.preventDefault();" title="&#1492;&#1505;&#1512; &#1502;&#1492;&#1512;&#1513;&#1497;&#1502;&#1492;"><i class="icon-x"></i></a>' +
            '</td>' +
            '<td class="col-data title" title="'+esc_quots(track.display_title)+'">' + track.display_title + '</td>' +
            '<td class="col-time">' + (track.hasOwnProperty('length') ? track.length : '&mdash;') + '</td>' +
        '</tr>'
	);
	
	var origColor = '#2F333E';
	$('#playlist').animate({backgroundColor:'#3BAD9B'},{duration:200,complete:function(){
	   $('#playlist').animate({backgroundColor:origColor},200);
	}});
	
	var persisted_playlist = {};
	$.each(myPlaylist.playlist,function(key,val){
		persisted_playlist[val.ID] = oz_cache[val.ID];
	});
	localStorage.setItem('oz_persisted_playlist',JSON.stringify(persisted_playlist));
	$('#clear-playlist').css('visibility','visible');
	if($('#playlist').width() <= 0 && show) {
		$('.icon-mlist').click();
	}
	
	$('.mlist span').text('('+$('.playlist-table > tbody > tr').length+')');
	
	return false;
}

function removeFromPlayList(tr) {
	var $ = jQuery;
	myPlaylist.remove(parseInt(tr.closest('tbody').children().index(tr)));
	//tr.remove();
	var persisted_playlist = {};
	var hazTracks = false;
	$.each(myPlaylist.playlist,function(idx,track){
		persisted_playlist[track.ID] = oz_cache[track.ID];
		hazTracks = true;
	});
	if(!hazTracks) {
		$('#clear-playlist').css('visibility','hidden');
	}
	localStorage.setItem('oz_persisted_playlist',JSON.stringify(persisted_playlist));
	return false;
}


function jplayerPlay(ID) {
	var $ = jQuery;
	nonPlaylist = true;
	$("#mp3-player").jPlayer("setMedia", {
		mp3: oz_cache[ID].src,
		'ID': ID
	}).jPlayer("play");
	return false;
}
	
function tooglePlayList() {
	var $ = jQuery;
	if ($("body").hasClass("play-list-open")) {
		$("body").removeClass("play-list-open");
	} else {
		$("body").addClass("play-list-open");
	}
	return false;
}

function updatePlaying(ID) {
	var $ = jQuery;
	if(ID == '' || ID == null || typeof ID === 'undefined') {
		ID = playing;
	}
	playing = ID;
	$('.playing').removeClass('playing');
	$('.result-'+playing+',.track-'+playing).addClass('playing');
}

var q_timeout = 0;
var none = true;
function oz_query(page,parts){
	var $ = jQuery;
	
	var req = {action: 'oz_play_query'};
	if(!parts) {
		clearTimeout(q_timeout);
		none = true;
		
		req['p'] = page || 1;
		
		// cache
		var cached = [];
		$.each(oz_cache,function(key,val){
			cached.push(key);
		});
		if(cached.length>0) {
			req['cached'] = cached.join('^');
		}
		
		// text search
		var search = $('#oz-search').val();
		if(search !== '' && search !== $('#oz-search').data('clearOnFocus')) {
			req['s'] = $.trim(search);
			none = false;
			$('#text-search-tag').html('<a>'+$.trim(search)+'<i class="icon-x"></i></a>').closest('#text-search-words').show();
			$('#clear-filters').css('visibility','visible');
		} else {
			search = '';
			$('#text-search-tag').html('').closest('#text-search-words').hide();
			if($('.oz-filters a.selected-filter').length == 0) {
				$('#clear-filters').css('visibility','hidden');
			}
		}
		
		// filters
		var filters = {}, hazFilters = false;
		$('.oz-filters a.selected-filter').each(function(){
			var tax = $(this).closest('.accordion').data('tax');
			// if no sibling filters are NOT selected, ein kan "filter"
			//if($('.accordion[data-tax='+tax+'] .oz-filters a').not('.selected-filter').length==0) {
			//	return;
			//}
			var catid = $(this).data('catid');
			if(typeof filters[tax] !== 'undefined' && filters[tax].length > 0) {
				filters[tax][filters[tax].length] = catid;
			} else {
				filters[tax] = [catid];
				hazFilters = true;
			}
		});
		if(hazFilters) {
			req['filters'] = filters;
			none = false;
		}
		if(none){
			$('.box .message').show();
			$('#criteria, #results_wrap').hide();
			
			$('.music-table tbody tr').not('.track-template').remove();
			//$('#pagination-top,#pagination-bottom').html('');
			$('#results-count,#mini-nav .results>span').text('(0)');
			localStorage.removeItem('oz_latest_results');
			return;
		}
		
		//Hide message and display criteria and results
		$('.box .message').hide();
		$('#criteria, #results_wrap').show();
	
		var is_loadmore = page > 1;
		if(is_loadmore) {
			$('#load-more').html('&#1496;&#1493;&#1506;&#1503;...'); // Loading...
		} else {
			$('#searching,#sing_label').show();
			$('.music-table > tfoot').hide();
			$('.music-table tbody tr').not('.track-template').remove();
		}
	} else {
		req['parts'] = parts;
	}
	q_timeout = setTimeout(function(){
		var $ = jQuery;
		$.ajax({
			type: 'POST',
			dataType: 'json',
			url:ajax_object.ajax_url /*+ '?XDEBUG_SESSION_START=ECLIPSE_DBGP'*/,
			data: req
		}).done(function(resp){
			if(is_loadmore) {
				$('#load-more').html('&#1514;&#1493;&#1510;&#1488;&#1493;&#1514; &#1504;&#1493;&#1505;&#1508;&#1493;&#1514;'); // More results
			} else {
				$('.music-table > tfoot').show();
			}
			if(parts) {
				resp.results[parts] = oz_cache[parts] ;
				resp.order.unshift(parts);
				resp.results_count ++;
			}
			var filled_in = processResults(resp.results,resp.order,resp.results_count,parts);
			//$('#pagination-top,#pagination-bottom').html(resp.pagination);
			updatePlaying();
			if(!parts) {
				oz_latest_results = {
					'data':filled_in,
					'filters': filters,
					'order': resp.order,
					//'pagination': resp.pagination,
					'results_count': resp.results_count,
					'search': search
				};
				localStorage.setItem('oz_latest_results', JSON.stringify(oz_latest_results));
				localStorage.setItem('oz_latest_results_ts', new Date().getTime());
			}
		}).fail(function(){
			console.log('query failure');
		}).always(function(){
			$('#searching,#sing_label').hide();
		});
	}, (parts ? 0 : 1000));
	if(parts) {
		q_timeout = null;
	}
}

function processResults(data,order,count,parts){
	var $ = jQuery;

	var odd_even = true;
	var parts_markup = parts ? '<tr class="parts-row parts-of-'+parts+'"><td colspan="6"><table class="parts-table"><tbody>' : null;
	var parts_total_time = {hr:0,min:0,sec:0};
	$.each(order,function(idx,ID){
		var track = data[ID];
		// TODO
		if(track == null) {
			track = oz_cache[ID];
			data[ID] = track; // for localStorage
			// TODO if fail
		}
		if(!none || parts) {
			var the_title = esc_quots(nvl(track.display_title));
			var the_oz_subject = esc_quots(first_prop(first_prop(track['oz_subject'])));
			var the_oz_presenter = esc_quots(first_prop(first_prop(track['oz_presenter'])));
			var the_oz_lang = esc_quots(first_prop(first_prop(track['oz_lang'])));
			var num_parts = track.hasOwnProperty('parts') ? track.parts : null;
			if(num_parts && !parts) {
				the_title = the_title.replace(/\s+[-\u2014]\s+\u05D7\u05DC\u05E7\s+[^\s]+$/,'');
			}
			var row_markup =
				'<tr class="'+(odd_even?'even':'odd')+' result-'+ID+ (num_parts && !parts ?' parts parts-available':'')+'">' +
				    '<td class="col-options">' +
				        (num_parts && !parts ? num_parts+' &#1495;&#1500;&#1511;&#1497;&#1501;' :
				        '<a class="oz-dload" data-id="'+ID+'" title="&#1492;&#1493;&#1512;&#1491;&#1492;"><i class="icon-download"></i></a>' +
				        '<a onClick="addToPlayList('+ID+',true);" title="&#1492;&#1493;&#1505;&#1507; &#1500;&#1512;&#1513;&#1497;&#1502;&#1514; &#1492;&#1513;&#1502;&#1506;&#1492;"><i class="icon-addtolist"></i></a>' +
				        '<a class="play" onClick="jplayerPlay('+ID+');" title="&#1504;&#1490;&#1503;"><i class="icon-play"></i></a>'
				        ) +
				    '</td>' +
				    '<td class="col-data col-title display-title"><a class="title-play cell-content" onclick="clickTrack(this,'+ID+');" title="'+the_title+'">'+the_title+'</a></td>' +
				    (parts ? '' :
				    '<td class="col-data oz-subject"><span class="cell-content" title="'+the_oz_subject+'">'+the_oz_subject+'</span></td>' +
				    '<td class="col-data oz-presenter"><span class="cell-content" title="'+the_oz_presenter+'">'+the_oz_presenter+'</span></td>' +
				    '<td class="col-data oz-lang"><span class="cell-content">'+the_oz_lang+'</span></td>'
				    ) +
				    '<td class="col-time">'+(num_parts && !parts ? '' : track.length||'&mdash;')+'</td>' +
				'</tr>';
			if(parts) {
				parts_markup += row_markup;
				if(track.length != null && /\d{1,2}:\d{1,2}/.test(track.length)) {
					var hr_min_sec = track.length.split(':');
					var segment_idx = 0;
					if(hr_min_sec.length > 2) {
						parts_total_time.hr += parseInt(hr_min_sec[segment_idx++]);
					}
					parts_total_time.min += parseInt(hr_min_sec[segment_idx++]);
					parts_total_time.sec += parseInt(hr_min_sec[segment_idx++]);
				}
			} else {
				$('.music-table > tbody').append(row_markup);
			}
		}
		// caching
		if(track != null) {
			oz_cache[ID] = track;
		}
		odd_even = !odd_even;
	});
	if(!parts) {
		$('#results-count,#mini-nav .results>span').text('('+(none || count==null ? 0 : count)+')');
		if($('.music-table > tbody > tr').length >= count) {
			$('.music-table > tfoot').hide();
		} else {
			$('.music-table > tfoot').show();
		}
	} else {
		$('.result-' + parts).after(parts_markup+'</tbody></table></td></tr>');
		parts_total_time.min += parseInt(parts_total_time.sec / 60);
		parts_total_time.sec = Math.round(60 * ((parts_total_time.sec / 60) % 1));
		parts_total_time.hr += parseInt(parts_total_time.min / 60);
		parts_total_time.min = Math.round(60 * ((parts_total_time.min / 60) % 1));
		$('.music-table > tbody > tr.result-' + parts + ' > td.col-time').text((parts_total_time.hr > 0 ? parts_total_time.hr + ':' : '' ) + parts_total_time.min + ':' + parts_total_time.sec);
	}
	jQuery('.parts-table a.title-play').each(function(){
	  t = jQuery(this).parents('.parts-row').prev().find('.title-play').text();
	  title = $(this).text();
	  $(this).text(title.replace(t, ''));
	});
	return data;
}

function esc_quots(text) {
	return text.replace(/'/g,'&apos;').replace(/"/g,'&quot;');
}

function nvl(val,ifnull) {
	return (typeof val === 'undefined' || val == null || val == '' ? (ifnull||'') : val) ;
}

function first_prop(obj) {
	if(obj == null || typeof obj !== 'object') {
		return '&mdash;';
	}
	var retval = '';
	jQuery.each(obj,function(key,val){
		retval = val;
		return false;
	});
	return retval;
}

function clickTrack(title_anchor,ID) {
	var $ =	jQuery;
	var tr = $(title_anchor).closest('tr');
	if(tr.is('.parts')) {
		if(tr.is('.parts-available')) {
			oz_query(null,ID);
			tr.addClass('expanded');
			tr.removeClass('parts-available');
		} else {
			$('.parts-of-'+ID).toggle();
			tr.toggleClass('expanded');
		}
		/*
		$.ajax({
			url: ajax_object.ajax_url,
			type: 'GET',
			cache: false,
			dataType: 'json',
			data: {action:'oz_get_parts','ID':ID}
		}).done(function(data){
			var rows = '';
			var odd_even = true;
			$.each(data,function(idx,track){
				rows += rowMarkup(ID,odd_even,null,track.the_title,track.the_oz_subject,track.the_oz_presenter,track.the_oz_lang,track.length);
			});
			odd_even = !odd_even;
			tr.after('<tr><td></td><td colspan="5"><table><tbody>'+rows+'</tbody></table></td></tr>');
			tr.removeClass('parts-available');
		}).fail(function(){
			console.log('fail');
		});
		*/
	} else {
		jplayerPlay(ID);
	}
}

function clear_playlist() {
	var $ = jQuery;
	myPlaylist.remove();
	$('.playlist-table tr').remove();
	localStorage.removeItem('oz_persisted_playlist');
	$('#clear-playlist').css('visibility','hidden');
	if($('.music-table tr.result-'+$('#mp3-player').data('jPlayer').status.media.ID).length==0) {
		$("#mp3-player").jPlayer("setMedia", {});
		//$('.playing').removeClass('playing');
	}
	$('.mlist span').text('(0)');
}

function clear_filters(evt) {
	var $ = jQuery;
	evt.preventDefault();
	$('#clear-filters').css('visibility','hidden');

	$('.oz-filters a.selected-filter').each(function(){
		$this = $(this);
		//var tax = $(this).closest('.accordion').data('tax');
		//if($('.accordion[data-tax='+tax+'] .oz-filters a').not('.selected-filter').length==0) {
		//	return;
		//}
		$this.removeClass('selected-filter');
		$this.children('i').addClass('icon-checkbox').removeClass('icon-checkbox-checked');
		toggleSelectedFilter($this.closest('.accordion').data('tax')/*,accordion.data('heb')*/,$this.data('catid'),$.trim($this.text()));
	});
	
	$('#oz-search').val($('#oz-search').data('clearOnFocus'));
	$('#text-search-tag').html('').closest('#text-search-words').hide();
	
	oz_query();
	evt.stopPropagation();
}
function toggle_search_tools(mode){
	var $ = jQuery;
 	if(mode == 'show'){
 		$('#search_tools, #player_wrap header').removeClass('min');
		//$('#player').animate({width:'80%'});
 		$('#player_wrap header, #search_tools').animate({width:'20%'},function(){
 			$('.block-search form *, .accordion, #search_tools .heading,#oz-search').fadeIn();
 			/*
 			if($('#playlist').width() == 0) {
 				$('#search_results').animate({width:'80%'});
 			} else {
 				$('#search_results').animate({width:'62%'});
 			}
 			*/
 		});

 	}else{
 			if(!$('#search_tools').hasClass('min')){
			 	$('#player_wrap header').animate({width:'5%'});
			 	$('#search_tools').animate({width:'6%'});
			 	/*
			 	if($('#playlist').width() == 0) {
	 				$('#search_results').animate({width:'94%'});
			 	} else {
	 				$('#search_results').animate({width:'68%'});
			 	}
			 	*/
			 	//$('#player').animate({width:'95%'});
			 	$('.block-search form *, .accordion, #search_tools .heading,#oz-search').fadeOut(function(){
			 			$('#search_tools, #player_wrap header').addClass('min');
			 	});
			 	$('#search_tools .icons').fadeIn();
			 }	
 	}
}

/*! Copyright (c) 2011 by Jonas Mosbech - https://github.com/jmosbech/StickyTableHeaders
    MIT license info: https://github.com/jmosbech/StickyTableHeaders/blob/master/license.txt */
(function(e,t){"use strict";function i(i,s){var n=this;n.$el=e(i),n.el=i,n.id=a++,n.$el.bind("destroyed",e.proxy(n.teardown,n)),n.$clonedHeader=null,n.$originalHeader=null,n.isSticky=!1,n.hasBeenSticky=!1,n.leftOffset=null,n.topOffset=null,n.init=function(){n.options=e.extend({},o,s),n.$el.each(function(){var t=e(this);t.css("padding",0),n.$scrollableArea=e(n.options.scrollableArea),n.$originalHeader=e("thead:first",this),n.$clonedHeader=n.$originalHeader.clone(),t.trigger("clonedHeader."+l,[n.$clonedHeader]),n.$clonedHeader.addClass("tableFloatingHeader"),n.$clonedHeader.css("display","none"),n.$originalHeader.addClass("tableFloatingHeaderOriginal"),n.$originalHeader.after(n.$clonedHeader),n.$printStyle=e('<style type="text/css" media="print">.tableFloatingHeader{display:none !important;}.tableFloatingHeaderOriginal{position:static !important;}</style>'),e("head").append(n.$printStyle)}),n.updateWidth(),n.toggleHeaders(),n.bind()},n.destroy=function(){n.$el.unbind("destroyed",n.teardown),n.teardown()},n.teardown=function(){n.isSticky&&n.$originalHeader.css("position","static"),e.removeData(n.el,"plugin_"+l),n.unbind(),n.$clonedHeader.remove(),n.$originalHeader.removeClass("tableFloatingHeaderOriginal"),n.$originalHeader.css("visibility","visible"),n.$printStyle.remove(),n.el=null,n.$el=null},n.bind=function(){n.$scrollableArea.on("scroll."+l,n.toggleHeaders),n.$scrollableArea[0]!==t&&(e(t).on("scroll."+l+n.id,n.setPositionValues),e(t).on("resize."+l+n.id,n.toggleHeaders)),n.$scrollableArea.on("resize."+l,n.toggleHeaders),n.$scrollableArea.on("resize."+l,n.updateWidth)},n.unbind=function(){n.$scrollableArea.off("."+l,n.toggleHeaders),n.$scrollableArea[0]!==t&&(e(t).off("."+l+n.id,n.setPositionValues),e(t).off("."+l+n.id,n.toggleHeaders)),n.$scrollableArea.off("."+l,n.updateWidth),n.$el.off("."+l),n.$el.find("*").off("."+l)},n.toggleHeaders=function(){n.$el&&n.$el.each(function(){var i,l=e(this),a=n.$scrollableArea[0]===t?isNaN(n.options.fixedOffset)?n.options.fixedOffset.height():n.options.fixedOffset:n.$scrollableArea.offset().top+(isNaN(n.options.fixedOffset)?0:n.options.fixedOffset),o=l.offset(),s=n.$scrollableArea.scrollTop()+a,r=n.$scrollableArea.scrollLeft(),d=n.$scrollableArea[0]===t?s>o.top:a>o.top,c=(n.$scrollableArea[0]===t?s:0)<o.top+l.height()-n.$clonedHeader.height()-(n.$scrollableArea[0]===t?0:a);d&&c?(i=o.left-r+n.options.leftOffset,n.setPositionValues(),n.$originalHeader.css({position:"fixed","margin-top":0,left:i,"z-index":1}),n.isSticky=!0,n.leftOffset=i,n.topOffset=a,n.$clonedHeader.css("display",""),n.updateWidth()):n.isSticky&&(n.$originalHeader.css("position","static"),n.$clonedHeader.css("display","none"),n.isSticky=!1,n.resetWidth(e("td,th",n.$clonedHeader),e("td,th",n.$originalHeader)))})},n.setPositionValues=function(){var i=e(t).scrollTop(),l=e(t).scrollLeft();!n.isSticky||0>i||i+e(t).height()>e(document).height()||0>l||l+e(t).width()>e(document).width()||n.$originalHeader.css({top:n.topOffset-(n.$scrollableArea[0]===t?0:i),left:n.leftOffset-(n.$scrollableArea[0]===t?0:l)})},n.updateWidth=function(){if(n.isSticky){var t=e("th,td",n.$originalHeader),i=e("th,td",n.$clonedHeader);n.cellWidths=[],n.getWidth(i),n.setWidth(i,t),n.$originalHeader.css("width",n.$clonedHeader.width())}},n.getWidth=function(t){t.each(function(t){var i,l=e(this);i="border-box"===l.css("box-sizing")?l.outerWidth():l.width(),n.cellWidths[t]=i})},n.setWidth=function(e,t){e.each(function(e){var i=n.cellWidths[e];t.eq(e).css({"min-width":i,"max-width":i})})},n.resetWidth=function(t,i){t.each(function(t){var l=e(this);i.eq(t).css({"min-width":l.css("min-width"),"max-width":l.css("max-width")})})},n.updateOptions=function(t){n.options=e.extend({},o,t),n.updateWidth(),n.toggleHeaders()},n.init()}var l="stickyTableHeaders",a=0,o={fixedOffset:0,leftOffset:0,scrollableArea:t};e.fn[l]=function(t){return this.each(function(){var a=e.data(this,"plugin_"+l);a?"string"==typeof t?a[t].apply(a):a.updateOptions(t):"destroy"!==t&&e.data(this,"plugin_"+l,new i(this,t))})}})(jQuery,window);

/*
 * jQuery Plugin: clearOnFocus
 * Version 1.0
 *
 * Copyright (c) 2009 David Comeau (http://www.davecomeau.net)
 * Licensed jointly under the GPL and MIT licenses.
 *
 */

(function($) {
	$.fn.clearOnFocus = function() {
		
		function clearOnFocusFocus(event)
		{
			if($(this).val() == $(this).data('clearOnFocus'))
			{
				$(this).val('');
			}
		}
		
		function clearOnFocusBlur(event)
		{
			if($.trim($(this).val()) == '')
			{
				$(this).val($(this).data('clearOnFocus'));
			}
		}
		
		return this.each(function()
			{
				$(this).data('clearOnFocus', $(this).attr('value'));
				
				//	unbind any previous listeners
				$(this).unbind('focus', clearOnFocusFocus);
				$(this).unbind('blur', clearOnFocusBlur);
				
				//	bind listeners to the functions
				$(this).bind('focus', clearOnFocusFocus);
				$(this).bind('blur', clearOnFocusBlur);
			}
		);
	};
})(jQuery);

jQuery(window).resize(function(){
	ticker_info();
});
function ticker_info(){
	jQuery('#jp-audio .info > *:first').stop().css({'margin-right':0})
	var w = 0;
	jQuery('#jp-audio .info > *').each(function(){
		w += jQuery(this).outerWidth();
	});
	var s = jQuery(window).width();

	//if total width of info is less than screen, return
	if(s>=w){return;}
	//animate margin-right towards negative value, until that value == total width, then reset margin-right to screen width and loop
	jQuery('#jp-audio .info > *:first').animate({'margin-right':w*-1}, 5000, 'linear', function(){
			jQuery('#jp-audio .info > *:first').css({'margin-right':s+10});
			loop_info(w, s);
	});
}
function loop_info(w, s){
	jQuery('#jp-audio .info > *:first').animate({'margin-right':w*-1}, 10000, 'linear', function(){
			jQuery('#jp-audio .info > *:first').css({'margin-right':s+10});
			loop_info(w,s);
	});
}